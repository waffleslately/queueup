import type { ListEntry } from "@/lib/types";

interface ParticipantListsProps {
  confirmed: ListEntry[];
  waitlisted: ListEntry[];
  capacity: number | null;
}

function EntryRow({
  entry,
  position,
  statusLabel,
}: {
  entry: ListEntry;
  position: number;
  statusLabel: "Confirmed" | "Waitlist";
}) {
  const isConfirmed = statusLabel === "Confirmed";

  return (
    <li
      className={
        entry.is_mine
          ? "flex min-h-12 items-center justify-between gap-3 rounded-xl bg-slate-100 px-3 py-2.5"
          : "flex min-h-12 items-center justify-between gap-3 px-3 py-2.5"
      }
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-500">
          {position}.
        </span>
        <span className="min-w-0 break-words text-sm font-medium text-slate-900">
          {entry.name}
        </span>
        {entry.is_mine ? (
          <span className="shrink-0 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800">
            You
          </span>
        ) : null}
      </div>

      <span
        className={
          isConfirmed
            ? "shrink-0 text-xs font-semibold text-emerald-800"
            : "shrink-0 text-xs font-semibold text-amber-800"
        }
      >
        {statusLabel}
      </span>
    </li>
  );
}

export function ParticipantLists({
  confirmed,
  waitlisted,
  capacity,
}: ParticipantListsProps) {
  if (confirmed.length === 0 && waitlisted.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <p className="text-sm font-medium text-slate-900">No one has joined yet</p>
        <p className="mt-1 text-sm text-slate-600">
          Be the first to add your name above.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <section
        aria-labelledby="confirmed-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id="confirmed-heading"
            className="text-base font-semibold text-slate-900"
          >
            Confirmed
          </h2>
          <span className="text-sm font-medium tabular-nums text-slate-600">
            {capacity === null
              ? `${confirmed.length}`
              : `${confirmed.length} / ${capacity}`}
          </span>
        </div>

        <ol className="mt-3 divide-y divide-slate-100">
          {confirmed.map((entry, idx) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              position={idx + 1}
              statusLabel="Confirmed"
            />
          ))}
        </ol>
      </section>

      {waitlisted.length > 0 ? (
        <section
          aria-labelledby="waitlist-heading"
          className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="waitlist-heading"
              className="text-base font-semibold text-slate-900"
            >
              Waitlist
            </h2>
            <span className="text-sm font-medium tabular-nums text-amber-900">
              {waitlisted.length} waiting
            </span>
          </div>

          <ol className="mt-3 divide-y divide-amber-200/70">
            {waitlisted.map((entry, idx) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                position={idx + 1}
                statusLabel="Waitlist"
              />
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
