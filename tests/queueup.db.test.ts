import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { QueueList } from "@/lib/types";

function loadEnvLocal(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

function makeAnonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function makeSignedInClient(): Promise<SupabaseClient> {
  const client = makeAnonClient();
  const { error } = await client.auth.signInAnonymously();
  if (error) {
    throw new Error(
      `Anonymous sign-in failed: ${error.message}. Ensure Anonymous Sign-Ins are enabled and the rate limit is raised (see README/config.toml).`
    );
  }
  return client;
}

async function fetchList(client: SupabaseClient, slug: string): Promise<QueueList> {
  const { data, error } = await client.rpc("get_list", { p_slug: slug });
  if (error) throw error;
  return data as QueueList;
}

function assertNoIdentityLeak(list: QueueList): void {
  expect("owner_id" in list).toBe(false);
  expect("user_id" in list).toBe(false);
  for (const entry of list.entries) {
    expect("owner_id" in entry).toBe(false);
    expect("user_id" in entry).toBe(false);
  }
}

describe("QueueUp real Supabase database tests", () => {
  beforeAll(() => {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      throw new Error(
        "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local. " +
          "Set up a Supabase project with Anonymous Sign-Ins enabled and rate limit raised above 60/hr/IP."
      );
    }
  });

  it("50 simultaneous joins with capacity 10 -> 10 confirmed, 40 waitlisted", async () => {
    const organizer = await makeSignedInClient();
    const { data: slug, error: createError } = await organizer.rpc("create_list", {
      p_title: "Concurrency Test 50",
      p_description: "Testing row locking under load",
      p_capacity: 10,
      p_request_id: crypto.randomUUID(),
    });
    expect(createError).toBeNull();
    expect(typeof slug).toBe("string");

    const users = await Promise.all(
      Array.from({ length: 50 }, () => makeSignedInClient())
    );

    const runId = crypto.randomUUID().slice(0, 6);
    const joinResults = await Promise.all(
      users.map((client, idx) =>
        client.rpc("join_list", {
          p_slug: slug,
          p_name: `Runner ${idx + 1} ${runId}`,
        })
      )
    );

    for (const res of joinResults) {
      expect(res.error).toBeNull();
    }

    const list = await fetchList(organizer, slug as string);
    assertNoIdentityLeak(list);

    const confirmed = list.entries.filter((e) => e.status === "confirmed");
    const waitlisted = list.entries.filter((e) => e.status === "waitlisted");

    expect(list.entries).toHaveLength(50);
    expect(confirmed).toHaveLength(10);
    expect(waitlisted).toHaveLength(40);
  });

  it("one user sends 10 simultaneous joins -> 1 entry", async () => {
    const organizer = await makeSignedInClient();
    const { data: slug, error: createError } = await organizer.rpc("create_list", {
      p_title: "Idempotent Join Test",
      p_description: "",
      p_capacity: 5,
      p_request_id: crypto.randomUUID(),
    });
    expect(createError).toBeNull();

    const user = await makeSignedInClient();
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        user.rpc("join_list", {
          p_slug: slug,
          p_name: idx === 0 ? "Aarav" : `Aarav Retry ${idx}`,
        })
      )
    );

    for (const res of results) {
      expect(res.error).toBeNull();
    }

    const firstId = (results[0]?.data as { id: string }).id;
    for (const res of results) {
      expect((res.data as { id: string }).id).toBe(firstId);
    }

    const list = await fetchList(organizer, slug as string);
    expect(list.entries).toHaveLength(1);
    expect(list.entries[0]?.id).toBe(firstId);
  });

  it("3 confirmed users leave at once -> next 3 by seq promoted", async () => {
    const organizer = await makeSignedInClient();
    const { data: slug, error: createError } = await organizer.rpc("create_list", {
      p_title: "Auto Promote Test",
      p_description: "",
      p_capacity: 4,
      p_request_id: crypto.randomUUID(),
    });
    expect(createError).toBeNull();

    const users = await Promise.all(
      Array.from({ length: 9 }, () => makeSignedInClient())
    );

    // Join sequentially so we know exact seq order for deterministic verification.
    for (let i = 0; i < users.length; i++) {
      const client = users[i]!;
      const { error } = await client.rpc("join_list", {
        p_slug: slug,
        p_name: `Player ${i + 1}`,
      });
      expect(error).toBeNull();
    }

    const before = await fetchList(organizer, slug as string);
    const waitlistedBefore = before.entries.filter((e) => e.status === "waitlisted");
    expect(waitlistedBefore).toHaveLength(5);

    const expectedPromotedIds = waitlistedBefore.slice(0, 3).map((e) => e.id);
    const expectedStillWaitlistedIds = waitlistedBefore.slice(3).map((e) => e.id);

    // First 3 confirmed users leave simultaneously.
    const leaveResults = await Promise.all(
      users.slice(0, 3).map((client) =>
        client.rpc("leave_list", { p_slug: slug })
      )
    );
    for (const res of leaveResults) {
      expect(res.error).toBeNull();
    }

    const after = await fetchList(organizer, slug as string);
    const confirmedAfter = after.entries.filter((e) => e.status === "confirmed");
    const waitlistedAfter = after.entries.filter((e) => e.status === "waitlisted");

    expect(after.entries).toHaveLength(6);
    expect(confirmedAfter).toHaveLength(4);
    expect(waitlistedAfter).toHaveLength(2);

    for (const id of expectedPromotedIds) {
      const entry = after.entries.find((e) => e.id === id);
      expect(entry?.status).toBe("confirmed");
    }
    for (const id of expectedStillWaitlistedIds) {
      const entry = after.entries.find((e) => e.id === id);
      expect(entry?.status).toBe("waitlisted");
    }
  });

  it("user B cannot rename or remove A's entry, update A's list, or access tables directly", async () => {
    const anonClient = makeAnonClient();
    const userA = await makeSignedInClient();
    const userB = await makeSignedInClient();

    const { data: slug, error: createError } = await userA.rpc("create_list", {
      p_title: "Security Test",
      p_description: "",
      p_capacity: 5,
      p_request_id: crypto.randomUUID(),
    });
    expect(createError).toBeNull();

    const { data: entryA, error: joinAError } = await userA.rpc("join_list", {
      p_slug: slug,
      p_name: "Alice",
    });
    expect(joinAError).toBeNull();
    const entryAId = (entryA as { id: string }).id;

    // Anon can read get_list, with is_owner=false and is_mine=false and no leaked IDs.
    const anonView = await fetchList(anonClient, slug as string);
    assertNoIdentityLeak(anonView);
    expect(anonView.is_owner).toBe(false);
    expect(anonView.entries[0]?.is_mine).toBe(false);

    // User B cannot rename A's entry.
    const { error: renameError } = await userB.rpc("rename_entry", {
      p_entry_id: entryAId,
      p_name: "Hacked",
    });
    expect(renameError?.message).toContain("NOT_ALLOWED");

    // User B calling leave_list does NOT remove A's entry.
    const { data: leaveB, error: leaveBError } = await userB.rpc("leave_list", {
      p_slug: slug,
    });
    expect(leaveBError).toBeNull();
    expect((leaveB as { removed: boolean }).removed).toBe(false);

    const viewAfterLeave = await fetchList(userA, slug as string);
    expect(viewAfterLeave.entries).toHaveLength(1);
    expect(viewAfterLeave.entries[0]?.name).toBe("Alice");

    // User B cannot update A's list.
    const { error: updateError } = await userB.rpc("update_list", {
      p_slug: slug,
      p_title: "Hijacked",
      p_description: "",
      p_capacity: 2,
    });
    expect(updateError?.message).toContain("NOT_ALLOWED");

    // Neither anon nor authenticated can read or write tables directly.
    for (const client of [anonClient, userB]) {
      const selectLists = await client.from("lists").select("*");
      expect(selectLists.error).not.toBeNull();

      const selectEntries = await client.from("entries").select("*");
      expect(selectEntries.error).not.toBeNull();

      const insertLists = await client.from("lists").insert({
        slug: "illegal-slug",
        title: "Illegal",
        request_id: crypto.randomUUID(),
        owner_id: crypto.randomUUID(),
      });
      expect(insertLists.error).not.toBeNull();

      const insertEntries = await client.from("entries").insert({
        list_id: crypto.randomUUID(),
        user_id: crypto.randomUUID(),
        name: "Illegal",
        name_key: "illegal",
        status: "confirmed",
      });
      expect(insertEntries.error).not.toBeNull();
    }
  });

  it("raising capacity promotes; lowering below confirmed fails; unlimited confirms all", async () => {
    const organizer = await makeSignedInClient();
    const { data: slug, error: createError } = await organizer.rpc("create_list", {
      p_title: "Capacity Test",
      p_description: "",
      p_capacity: 2,
      p_request_id: crypto.randomUUID(),
    });
    expect(createError).toBeNull();

    const users = await Promise.all(
      Array.from({ length: 5 }, () => makeSignedInClient())
    );
    for (let i = 0; i < users.length; i++) {
      const { error } = await users[i]!.rpc("join_list", {
        p_slug: slug,
        p_name: `Member ${i + 1}`,
      });
      expect(error).toBeNull();
    }

    // Lowering below confirmed count (2) fails with CAPACITY_TOO_LOW.
    const { error: lowError } = await organizer.rpc("update_list", {
      p_slug: slug,
      p_title: "Capacity Test",
      p_description: "",
      p_capacity: 1,
    });
    expect(lowError?.message).toContain("CAPACITY_TOO_LOW");

    // Raising capacity to 4 promotes next 2 by seq.
    const { error: raiseError } = await organizer.rpc("update_list", {
      p_slug: slug,
      p_title: "Capacity Test",
      p_description: "Expanded",
      p_capacity: 4,
    });
    expect(raiseError).toBeNull();

    const afterRaise = await fetchList(organizer, slug as string);
    expect(afterRaise.capacity).toBe(4);
    expect(afterRaise.entries.slice(0, 4).every((e) => e.status === "confirmed")).toBe(
      true
    );
    expect(afterRaise.entries[4]?.status).toBe("waitlisted");

    // Unlimited capacity confirms everyone.
    const { error: unlimitedError } = await organizer.rpc("update_list", {
      p_slug: slug,
      p_title: "Capacity Test",
      p_description: "Unlimited",
      p_capacity: null,
    });
    expect(unlimitedError).toBeNull();

    const afterUnlimited = await fetchList(organizer, slug as string);
    expect(afterUnlimited.capacity).toBeNull();
    expect(afterUnlimited.entries.every((e) => e.status === "confirmed")).toBe(true);
  });

  it("enforces create_list request_id idempotency, name_key normalization, and Hindi/emoji names", async () => {
    const organizer = await makeSignedInClient();
    const reqId = crypto.randomUUID();
    const [r1, r2] = await Promise.all([
      organizer.rpc("create_list", {
        p_title: "चाय Party ☕",
        p_description: "सभी का स्वागत है",
        p_capacity: 5,
        p_request_id: reqId,
      }),
      organizer.rpc("create_list", {
        p_title: "चाय Party ☕",
        p_description: "सभी का स्वागत है",
        p_capacity: 5,
        p_request_id: reqId,
      }),
    ]);

    expect(r1.error).toBeNull();
    expect(r2.error).toBeNull();
    expect(r1.data).toBe(r2.data);

    const slug = r1.data as string;
    const u1 = await makeSignedInClient();
    const u2 = await makeSignedInClient();

    const { error: join1Err } = await u1.rpc("join_list", {
      p_slug: slug,
      p_name: "  Riya   Sharma  ",
    });
    expect(join1Err).toBeNull();

    const { error: join2Err } = await u2.rpc("join_list", {
      p_slug: slug,
      p_name: "riya sharma",
    });
    expect(join2Err?.message).toContain("NAME_TAKEN");

    const { error: joinHindiErr } = await u2.rpc("join_list", {
      p_slug: slug,
      p_name: "राहुल 🏏",
    });
    expect(joinHindiErr).toBeNull();

    const list = await fetchList(organizer, slug);
    expect(list.title).toBe("चाय Party ☕");
    expect(list.entries.map((e) => e.name)).toEqual(["Riya Sharma", "राहुल 🏏"]);
  });
});
