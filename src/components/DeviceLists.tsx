"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { readDeviceLists } from "@/lib/device-lists";
import type { SavedListRef } from "@/lib/types";

let cachedRaw: string | null = null;
let cachedLists: SavedListRef[] = [];

function getClientSnapshot(): SavedListRef[] {
  try {
    const raw = window.localStorage.getItem("queueup.device_lists.v1");
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedLists = readDeviceLists();
    }
    return cachedLists;
  } catch {
    return cachedLists;
  }
}

function getServerSnapshot(): SavedListRef[] | null {
  return null;
}

function subscribe(callback: () => void): () => void {
  const handler = () => {
    cachedRaw = null;
    callback();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

export function DeviceLists() {
  const lists = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  if (lists === null) {
    return null;
  }

  return (
    <section
      aria-labelledby="device-lists-heading"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="device-lists-heading"
        className="text-base font-semibold text-slate-900"
      >
        Lists on this device
      </h2>

      {lists.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          Lists you create or join on this browser will appear here for quick
          access.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {lists.map((item) => (
            <li key={item.slug}>
              <Link
                href={`/l/${item.slug}`}
                className="flex min-h-12 items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <span className="min-w-0 truncate text-sm font-medium text-slate-900">
                  {item.title}
                </span>
                <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {item.role === "organizer" ? "Organizer" : "Joined"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
