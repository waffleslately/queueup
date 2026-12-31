"use client";

import { useState } from "react";

interface ShareButtonProps {
  slug: string;
  title: string;
}

export function ShareButton({ slug, title }: ShareButtonProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  async function handleShare() {
    const url = `${window.location.origin}/l/${slug}`;
    setFeedback(null);
    setFallbackUrl(null);

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(url);
        setFeedback("Link copied");
        return;
      }
    } catch {
      // Fall through to Web Share / manual copy field.
    }

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url });
        setFeedback("Link shared");
        return;
      }
    } catch {
      // User cancelled or share failed; show selectable URL below.
    }

    setFallbackUrl(url);
    setFeedback("Copy the link below");
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={handleShare}
        className="min-h-11 shrink-0 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-xs transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
      >
        Share link
      </button>

      {feedback ? (
        <span aria-live="polite" className="text-xs font-medium text-emerald-700">
          {feedback}
        </span>
      ) : null}

      {fallbackUrl ? (
        <input
          type="text"
          readOnly
          aria-label="Shareable list link"
          value={fallbackUrl}
          onFocus={(e) => e.currentTarget.select()}
          className="w-56 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
        />
      ) : null}
    </div>
  );
}
