"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createList } from "@/lib/api";
import { saveDeviceList } from "@/lib/device-lists";
import { getErrorMessage } from "@/lib/errors";
import {
  DESCRIPTION_MAX,
  TITLE_MAX,
  capacityInputSchema,
  codePointLength,
  descriptionSchema,
  titleSchema,
} from "@/lib/validation";

function generateRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  throw new Error("Secure random UUID generation is not available in this browser.");
}

export function CreateListForm() {
  const router = useRouter();
  const [requestId] = useState<string>(() => generateRequestId());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [capacityInput, setCapacityInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const titleCount = codePointLength(title.trim());
  const descCount = codePointLength(description.trim());

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);

    const parsedTitle = titleSchema.safeParse(title);
    if (!parsedTitle.success) {
      setError(parsedTitle.error.issues[0]?.message ?? "Please enter a valid title.");
      return;
    }

    const parsedDesc = descriptionSchema.safeParse(description);
    if (!parsedDesc.success) {
      setError(
        parsedDesc.error.issues[0]?.message ?? "Please check the description."
      );
      return;
    }

    const parsedCapacity = capacityInputSchema.safeParse(capacityInput);
    if (!parsedCapacity.success) {
      setError(
        parsedCapacity.error.issues[0]?.message ?? "Please check the capacity."
      );
      return;
    }

    setPending(true);
    try {
      const slug = await createList({
        title: parsedTitle.data,
        description: parsedDesc.data,
        capacity: parsedCapacity.data,
        requestId,
      });

      saveDeviceList({
        slug,
        title: parsedTitle.data,
        role: "organizer",
      });

      router.push(`/l/${slug}`);
    } catch (err) {
      setError(getErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      noValidate
    >
      <h2 className="text-lg font-semibold text-slate-900">Create a list</h2>
      <p className="mt-1 text-sm text-slate-600">
        Share one link on WhatsApp. Everyone gets a real spot or a waitlist
        position automatically.
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="list-title"
              className="text-sm font-medium text-slate-900"
            >
              List title <span className="text-rose-700">*</span>
            </label>
            <span className="text-xs text-slate-500">
              {titleCount}/{TITLE_MAX}
            </span>
          </div>
          <input
            id="list-title"
            name="title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Sunday Cricket — Ground 2"
            disabled={pending}
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="list-description"
              className="text-sm font-medium text-slate-900"
            >
              Details <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <span className="text-xs text-slate-500">
              {descCount}/{DESCRIPTION_MAX}
            </span>
          </div>
          <textarea
            id="list-description"
            name="description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="7:00 AM sharp, bring whites"
            disabled={pending}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="list-capacity"
            className="block text-sm font-medium text-slate-900"
          >
            Slot limit <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input
            id="list-capacity"
            name="capacity"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={capacityInput}
            onChange={(e) => setCapacityInput(e.target.value)}
            placeholder="Leave blank for unlimited"
            disabled={pending}
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-100 disabled:text-slate-500"
          />
          <p className="mt-1 text-xs text-slate-500">
            Extra sign-ups join the waitlist and auto-promote if someone leaves.
          </p>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-base font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {pending ? "Creating list…" : "Create list"}
      </button>
    </form>
  );
}
