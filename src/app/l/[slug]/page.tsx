"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { EntryControls } from "@/components/EntryControls";
import { OrganizerEditPanel } from "@/components/OrganizerEditPanel";
import { OrganizerExportMenu } from "@/components/OrganizerExportMenu";
import { ParticipantLists } from "@/components/ParticipantLists";
import { ShareButton } from "@/components/ShareButton";
import { useQueueList, type LiveStatus } from "@/hooks/useQueueList";
import { saveDeviceList } from "@/lib/device-lists";

const LIVE_LABELS: Record<LiveStatus, { text: string; className: string }> = {
  connecting: {
    text: "Connecting…",
    className: "border-slate-300 bg-slate-50 text-slate-700",
  },
  live: {
    text: "Live updates on",
    className: "border-emerald-300 bg-emerald-50 text-emerald-900",
  },
  reconnecting: {
    text: "Reconnecting…",
    className: "border-amber-300 bg-amber-50 text-amber-900",
  },
};

export default function ListPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const { list, loading, notFound, error, liveStatus, refetch } =
    useQueueList(slug);

  useEffect(() => {
    if (!list || !slug) return;
    if (list.is_owner || list.entries.some((entry) => entry.is_mine)) {
      saveDeviceList({
        slug,
        title: list.title,
        role: list.is_owner ? "organizer" : "participant",
      });
    }
  }, [list, slug]);

  if (loading && !list) {
    return (
      <main className="mx-auto max-w-lg px-4 py-8">
        <div
          aria-busy="true"
          aria-live="polite"
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="h-7 w-2/3 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
          <p className="text-sm text-slate-500">Loading list…</p>
        </div>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">List not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            Check the link you received or create a new sign-up list.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Create a list
          </Link>
        </div>
      </main>
    );
  }

  if (error && !list) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            Could not load this list
          </h1>
          <p role="alert" className="mt-2 text-sm text-rose-800">
            {error}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => void refetch()}
              className="min-h-11 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Retry
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!list) {
    return null;
  }

  const confirmed = list.entries.filter((entry) => entry.status === "confirmed");
  const waitlisted = list.entries.filter((entry) => entry.status === "waitlisted");
  const myEntry = list.entries.find((entry) => entry.is_mine) ?? null;

  const myPosition = myEntry
    ? myEntry.status === "confirmed"
      ? confirmed.findIndex((entry) => entry.id === myEntry.id) + 1
      : waitlisted.findIndex((entry) => entry.id === myEntry.id) + 1
    : null;

  const liveBadge = LIVE_LABELS[liveStatus];

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-6 sm:py-10">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/"
          className="text-sm font-semibold text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
        >
          ← QueueUp
        </Link>
        <span
          aria-live="polite"
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${liveBadge.className}`}
        >
          {liveBadge.text}
        </span>
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900">
              {list.title}
            </h1>
            {list.description ? (
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-600">
                {list.description}
              </p>
            ) : null}
          </div>
          <ShareButton slug={slug} title={list.title} />
        </div>

        <dl className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3.5 text-sm">
          <div className="rounded-lg bg-slate-100 px-3 py-1.5">
            <dt className="sr-only">Capacity status</dt>
            <dd className="font-semibold tabular-nums text-slate-900">
              {list.capacity === null
                ? `${confirmed.length} joined · No limit`
                : `${confirmed.length} / ${list.capacity} filled`}
            </dd>
          </div>
          {waitlisted.length > 0 ? (
            <div className="rounded-lg bg-amber-100 px-3 py-1.5">
              <dt className="sr-only">Waitlist count</dt>
              <dd className="font-semibold tabular-nums text-amber-950">
                {waitlisted.length} on waitlist
              </dd>
            </div>
          ) : null}
        </dl>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            {error}
          </p>
        ) : null}
      </header>

      <EntryControls
        slug={slug}
        myEntry={myEntry}
        position={myPosition}
        capacity={list.capacity}
        confirmedCount={confirmed.length}
        onChanged={async (action) => {
          if (action === "joined" || action === "renamed") {
            saveDeviceList({
              slug,
              title: list.title,
              role: list.is_owner ? "organizer" : "participant",
            });
          }
          await refetch();
        }}
      />

      <ParticipantLists
        confirmed={confirmed}
        waitlisted={waitlisted}
        capacity={list.capacity}
      />

      {list.is_owner ? (
        <>
          <OrganizerEditPanel
            slug={slug}
            title={list.title}
            description={list.description}
            capacity={list.capacity}
            confirmedCount={confirmed.length}
            onUpdated={async (nextTitle) => {
              saveDeviceList({
                slug,
                title: nextTitle,
                role: "organizer",
              });
              await refetch();
            }}
          />
          <OrganizerExportMenu slug={slug} list={list} />
        </>
      ) : null}
    </main>
  );
}
