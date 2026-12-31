"use client";

import Link from "next/link";
import { useState } from "react";
import {
  buildCsvContent,
  buildCsvFilename,
  buildWhatsAppUrl,
  downloadCsvFile,
  formatWhatsAppText,
} from "@/lib/exports";
import type { QueueList } from "@/lib/types";

interface OrganizerExportMenuProps {
  slug: string;
  list: QueueList;
}

export function OrganizerExportMenu({ slug, list }: OrganizerExportMenuProps) {
  const [showPreview, setShowPreview] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const whatsAppText = formatWhatsAppText(list);
  const whatsAppUrl = buildWhatsAppUrl(whatsAppText);

  async function handleCopyWhatsApp() {
    setFeedback(null);
    setError(null);

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(whatsAppText);
        setFeedback("WhatsApp text copied");
        return;
      }
      setShowPreview(true);
      setFeedback("Select and copy the text below");
    } catch {
      setShowPreview(true);
      setFeedback("Select and copy the text below");
    }
  }

  function handleDownloadCsv() {
    setFeedback(null);
    setError(null);

    try {
      const content = buildCsvContent(list);
      const filename = buildCsvFilename(slug);
      downloadCsvFile(filename, content);
      setFeedback(`Downloaded ${filename}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download CSV file."
      );
    }
  }

  return (
    <section
      aria-labelledby="export-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="export-heading"
          className="text-sm font-semibold uppercase tracking-wide text-slate-500"
        >
          Export list
        </h2>
        <button
          type="button"
          onClick={() => setShowPreview((prev) => !prev)}
          className="text-xs font-semibold text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
        >
          {showPreview ? "Hide preview" : "Preview WhatsApp text"}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={handleCopyWhatsApp}
          className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Copy WhatsApp text
        </button>

        <a
          href={whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-700 bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
        >
          Open in WhatsApp
        </a>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Download CSV
        </button>

        <Link
          href={`/l/${slug}/print`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Print / Save PDF
        </Link>
      </div>

      {feedback ? (
        <p aria-live="polite" className="mt-3 text-xs font-medium text-emerald-700">
          {feedback}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          {error}
        </p>
      ) : null}

      {showPreview ? (
        <div className="mt-3">
          <label
            htmlFor="whatsapp-preview"
            className="block text-xs font-medium text-slate-600"
          >
            WhatsApp formatted text
          </label>
          <textarea
            id="whatsapp-preview"
            readOnly
            rows={Math.min(12, Math.max(4, whatsAppText.split("\n").length + 1))}
            value={whatsAppText}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900"
          />
        </div>
      ) : null}
    </section>
  );
}
