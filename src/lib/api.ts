import { ensureAnonymousSession, getSupabase } from "./supabase";
import type { ListEntry, QueueList } from "./types";
import {
  createListSchema,
  listEntrySchema,
  nameSchema,
  queueListSchema,
  updateListSchema,
} from "./validation";

export async function getList(slug: string): Promise<QueueList> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc("get_list", { p_slug: slug });

  if (error) {
    throw error;
  }

  return queueListSchema.parse(data);
}

export async function createList(input: {
  title: string;
  description: string;
  capacity: number | null;
  requestId: string;
}): Promise<string> {
  const parsed = createListSchema.parse({
    title: input.title,
    description: input.description,
    capacity: input.capacity,
  });

  await ensureAnonymousSession();
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc("create_list", {
    p_title: parsed.title,
    p_description: parsed.description,
    p_capacity: parsed.capacity,
    p_request_id: input.requestId,
  });

  if (error) {
    throw error;
  }

  if (typeof data !== "string" || data.trim() === "") {
    throw new Error("Could not create list.");
  }

  return data;
}

export async function joinList(slug: string, name: string): Promise<ListEntry> {
  const validName = nameSchema.parse(name);

  await ensureAnonymousSession();
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc("join_list", {
    p_slug: slug,
    p_name: validName,
  });

  if (error) {
    throw error;
  }

  return listEntrySchema.parse(data);
}

export async function renameEntry(entryId: string, name: string): Promise<ListEntry> {
  const validName = nameSchema.parse(name);

  await ensureAnonymousSession();
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc("rename_entry", {
    p_entry_id: entryId,
    p_name: validName,
  });

  if (error) {
    throw error;
  }

  return listEntrySchema.parse(data);
}

export async function leaveList(slug: string): Promise<{ removed: boolean }> {
  await ensureAnonymousSession();
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc("leave_list", {
    p_slug: slug,
  });

  if (error) {
    throw error;
  }

  const removed =
    typeof data === "object" &&
    data !== null &&
    "removed" in data &&
    Boolean((data as { removed?: unknown }).removed);

  return { removed };
}

export async function updateList(input: {
  slug: string;
  title: string;
  description: string;
  capacity: number | null;
}): Promise<void> {
  const parsed = updateListSchema.parse({
    title: input.title,
    description: input.description,
    capacity: input.capacity,
  });

  await ensureAnonymousSession();
  const supabase = getSupabase();

  const { error } = await supabase.rpc("update_list", {
    p_slug: input.slug,
    p_title: parsed.title,
    p_description: parsed.description,
    p_capacity: parsed.capacity,
  });

  if (error) {
    throw error;
  }
}
