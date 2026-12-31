"use client";

import { useState, type FormEvent } from "react";
import { updateList } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import {
  DESCRIPTION_MAX,
  TITLE_MAX,
  capacityInputSchema,
  codePointLength,
  descriptionSchema,
  titleSchema,
} from "@/lib/validation";

interface OrganizerEditPanelProps {
  slug: string;
  title: string;
  description: string;
  capacity: number | null;
  confirmedCount: number;
  onUpdated: (nextTitle: string) => Promise<void>;
}

export function OrganizerEditPanel({
  slug,
  title,
  description,
  capacity,
  confirmedCount,
  onUpdated,
}: OrganizerEditPanelProps) {
  const [open, setOpen] = useState(false);
  const [titleInput, setTitleInput] = useState(title);
  const [descInput, setDescInput] = useState(description);
  const [capInput, setCapInput] = useState(capacity === null ? "" : String(capacity));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  function handleOpen() {
    setTitleInput(title);
    setDescInput(description);
    setCapInput(capacity === null ? "" : String(capacity));
    setError(null);
    setSavedNotice(null);
    setOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    setSavedNotice(null);

    const parsedTitle = titleSchema.safeParse(titleInput);
    if (!parsedTitle.success) {
      setError(parsedTitle.error.issues[0]?.message ?? "Please check the title.");
      return;
    }

    const parsedDesc = descriptionSchema.safeParse(descInput);
    if (!parsedDesc.success) {
      setError(
        parsedDesc.error.issues[0]?.message ?? "Please check the description."
      );
      return;
    }

    const parsedCap = capacityInputSchema.safeParse(capInput);
    if (!parsedCap.success) {
      setError(parsedCap.error.issues[0]?.message ?? "Please check the capacity.");
      return;
    }

    setPending(true);
    try {
      await updateList({
        slug,
        title: parsedTitle.data,
        description: parsedDesc.data,
        capacity: parsedCap.data,
      });
      await onUpdated(parsedTitle.data);
      setOpen(false);
      setSavedNotice("List updated");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="organizer-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="organizer-heading"
            className="text-sm font-semibold uppercase tracking-wide text-slate-500"
          >
            Organizer controls
          </h2>
          {savedNotice ? (
            <p aria-live="polite" className="mt-0.5 text-xs font-medium text-emerald-700">
              {savedNotice}
            </p>
          ) : null}
        </div>

        {!open ? (
          <button
            type="button"
            onClick={handleOpen}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            Edit list
          </button>
        ) : null}
      </div>

      {open ? (
        <form onSubmit={handleSave} className="mt-4 space-y-4" noValidate>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="edit-title"
                className="text-sm font-medium text-slate-900"
              >
                List title
              </label>
              <span className="text-xs text-slate-500">
                {codePointLength(titleInput.trim())}/{TITLE_MAX}
              </span>
            </div>
            <input
              id="edit-title"
              type="text"
              required
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              disabled={pending}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="edit-description"
                className="text-sm font-medium text-slate-900"
              >
                Details
              </label>
              <span className="text-xs text-slate-500">
                {codePointLength(descInput.trim())}/{DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="edit-description"
              rows={2}
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              disabled={pending}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="edit-capacity"
              className="block text-sm font-medium text-slate-900"
            >
              Slot limit
            </label>
            <input
              id="edit-capacity"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={capInput}
              onChange={(e) => setCapInput(e.target.value)}
              placeholder="Leave blank for unlimited"
              disabled={pending}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100"
            />
            <p className="mt-1 text-xs text-slate-500">
              Currently {confirmedCount} confirmed. Raising the limit promotes the
              waitlist automatically.
            </p>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
            >
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="min-h-11 flex-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:bg-slate-400"
            >
              {pending ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
