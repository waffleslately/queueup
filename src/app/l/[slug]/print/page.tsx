"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueueList } from "@/hooks/useQueueList";

export default function PrintListPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const { list, loading, notFound, error, refetch } = useQueueList(slug);

  if (loading && !list) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-10">
        <p className="text-sm text-slate-600">Loading printable view…</p>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12 text-center">
        <h1 className="text-xl font-bold text-slate-900">List not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This list link does not exist.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go home
        </Link>
      </main>
    );
  }

  if (error && !list) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12 text-center">
        <h1 className="text-xl font-bold text-slate-900">
          Could not load printable view
        </h1>
        <p role="alert" className="mt-2 text-sm text-rose-800">
          {error}
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-11 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Retry
          </button>
          <Link
            href={`/l/${slug}`}
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900"
          >
            Back to list
          </Link>
        </div>
      </main>
    );
  }

  if (!list) {
    return null;
  }

  const confirmed = list.entries.filter((entry) => entry.status === "confirmed");
  const waitlisted = list.entries.filter((entry) => entry.status === "waitlisted");

  return (
    <main className="print-sheet mx-auto max-w-2xl bg-white px-6 py-8 text-slate-900">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 print:hidden">
        <Link
          href={`/l/${slug}`}
          className="text-sm font-semibold text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
        >
          ← Back to list
        </Link>
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-11 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            Print / Save as PDF
          </button>
          <span className="text-xs text-slate-500">
            Choose &ldquo;Save as PDF&rdquo; in your browser print dialog.
          </span>
        </div>
      </div>

      <header className="border-b-2 border-slate-900 pb-4">
        <h1 className="break-words text-2xl font-bold tracking-tight">
          {list.title}
        </h1>
        {list.description ? (
          <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-700">
            {list.description}
          </p>
        ) : null}
        <p className="mt-3 text-sm font-medium text-slate-700">
          {list.capacity === null
            ? `${confirmed.length} confirmed · Unlimited capacity`
            : `${confirmed.length} / ${list.capacity} confirmed`}
          {waitlisted.length > 0 ? ` · ${waitlisted.length} waitlisted` : ""}
        </p>
      </header>

      <section className="mt-6">
        <h2 className="text-lg font-bold text-slate-900">Confirmed</h2>
        {confirmed.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No confirmed entries yet.</p>
        ) : (
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left">
                <th className="w-12 py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Name</th>
                <th className="w-28 py-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {confirmed.map((entry, idx) => (
                <tr key={entry.id} className="break-inside-avoid border-b border-slate-200">
                  <td className="py-2 pr-3 tabular-nums text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2 pr-3 break-words font-medium text-slate-900">
                    {entry.name}
                  </td>
                  <td className="py-2 text-right text-slate-700">Confirmed</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {waitlisted.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-slate-900">Waitlist</h2>
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left">
                <th className="w-12 py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Name</th>
                <th className="w-28 py-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {waitlisted.map((entry, idx) => (
                <tr key={entry.id} className="break-inside-avoid border-b border-slate-200">
                  <td className="py-2 pr-3 tabular-nums text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2 pr-3 break-words font-medium text-slate-900">
                    {entry.name}
                  </td>
                  <td className="py-2 text-right text-slate-700">Waitlist</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <footer className="mt-8 border-t border-slate-200 pt-3 text-xs text-slate-500">
        QueueUp · Printed from /l/{slug}
      </footer>
    </main>
  );
}
