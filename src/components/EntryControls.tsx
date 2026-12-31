"use client";

import { useState, type FormEvent } from "react";
import { joinList, leaveList, renameEntry } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import type { ListEntry } from "@/lib/types";
import { NAME_MAX, codePointLength, nameSchema } from "@/lib/validation";

interface EntryControlsProps {
  slug: string;
  myEntry: ListEntry | null;
  position: number | null;
  capacity: number | null;
  confirmedCount: number;
  onChanged: (action: "joined" | "renamed" | "left") => Promise<void>;
}

export function EntryControls({
  slug,
  myEntry,
  position,
  capacity,
  confirmedCount,
  onChanged,
}: EntryControlsProps) {
  const [nameInput, setNameInput] = useState("");
  const [editing, setEditing] = useState(false);
  const [renameInput, setRenameInput] = useState("");
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFull = capacity !== null && confirmedCount >= capacity;

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    const parsed = nameSchema.safeParse(nameInput);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please enter a valid name.");
      return;
    }

    setPending(true);
    try {
      await joinList(slug, parsed.data);
      setNameInput("");
      await onChanged("joined");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !myEntry) return;

    setError(null);
    const parsed = nameSchema.safeParse(renameInput);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please enter a valid name.");
      return;
    }

    setPending(true);
    try {
      await renameEntry(myEntry.id, parsed.data);
      setEditing(false);
      await onChanged("renamed");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function handleConfirmLeave() {
    if (pending) return;

    setError(null);
    setPending(true);
    try {
      await leaveList(slug);
      setConfirmingLeave(false);
      setEditing(false);
      await onChanged("left");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (!myEntry) {
    return (
      <section
        aria-labelledby="join-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 id="join-heading" className="text-base font-semibold text-slate-900">
          {isFull ? "Join the waitlist" : "Add your name"}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {isFull
            ? "All spots are filled right now. You will be promoted automatically if someone leaves."
            : "Your entry is tied to this browser so nobody else can overwrite it."}
        </p>

        <form onSubmit={handleJoin} className="mt-4 space-y-3" noValidate>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="join-name"
                className="text-sm font-medium text-slate-900"
              >
                Your name
              </label>
              <span className="text-xs text-slate-500">
                {codePointLength(nameInput.trim())}/{NAME_MAX}
              </span>
            </div>
            <input
              id="join-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Rahul Sharma"
              disabled={pending}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="flex min-h-12 w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-base font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {pending
              ? "Saving…"
              : isFull
                ? "Join waitlist"
                : "Join list"}
          </button>
        </form>
      </section>
    );
  }

  const isConfirmed = myEntry.status === "confirmed";

  return (
    <section
      aria-labelledby="your-entry-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="your-entry-heading"
          className="text-sm font-semibold uppercase tracking-wide text-slate-500"
        >
          Your entry
        </h2>
        <span
          className={
            isConfirmed
              ? "rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900"
              : "rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900"
          }
        >
          {isConfirmed
            ? `Confirmed${position ? ` #${position}` : ""}`
            : `Waitlisted${position ? ` #${position}` : ""}`}
        </span>
      </div>

      {!editing ? (
        <p className="mt-2 text-lg font-semibold text-slate-900 break-words">
          {myEntry.name}
        </p>
      ) : (
        <form onSubmit={handleRename} className="mt-3 space-y-3" noValidate>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="rename-input"
                className="text-sm font-medium text-slate-900"
              >
                New name
              </label>
              <span className="text-xs text-slate-500">
                {codePointLength(renameInput.trim())}/{NAME_MAX}
              </span>
            </div>
            <input
              id="rename-input"
              name="rename"
              type="text"
              required
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              disabled={pending}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="min-h-11 flex-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:bg-slate-400"
            >
              {pending ? "Saving…" : "Save name"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
        >
          {error}
        </p>
      ) : null}

      {confirmingLeave ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
          <p className="text-sm font-medium text-rose-900">
            Remove your name from this list?
            {isConfirmed
              ? " The next person on the waitlist will take your spot."
              : ""}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={handleConfirmLeave}
              className="min-h-11 flex-1 rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 disabled:bg-rose-400"
            >
              {pending ? "Leaving…" : "Confirm leave"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setConfirmingLeave(false);
                setError(null);
              }}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              Keep spot
            </button>
          </div>
        </div>
      ) : !editing ? (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setRenameInput(myEntry.name);
              setError(null);
              setConfirmingLeave(false);
              setEditing(true);
            }}
            className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:opacity-50"
          >
            Rename
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError(null);
              setConfirmingLeave(true);
            }}
            className="min-h-11 flex-1 rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-800 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 disabled:opacity-50"
          >
            Leave list
          </button>
        </div>
      ) : null}
    </section>
  );
}
