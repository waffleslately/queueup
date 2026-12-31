import type { SavedListRef } from "./types";

const STORAGE_KEY = "queueup.device_lists.v1";
const MAX_ITEMS = 25;

export function readDeviceLists(): SavedListRef[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedListRef => {
        if (!item || typeof item !== "object") return false;
        const candidate = item as Record<string, unknown>;
        return (
          typeof candidate.slug === "string" &&
          typeof candidate.title === "string" &&
          (candidate.role === "organizer" || candidate.role === "participant") &&
          typeof candidate.updatedAt === "number"
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

export function saveDeviceList(entry: {
  slug: string;
  title: string;
  role: "organizer" | "participant";
}): void {
  try {
    const existing = readDeviceLists();
    const previous = existing.find((item) => item.slug === entry.slug);
    const nextRole: "organizer" | "participant" =
      previous?.role === "organizer" || entry.role === "organizer"
        ? "organizer"
        : "participant";

    const updated: SavedListRef[] = [
      {
        slug: entry.slug,
        title: entry.title,
        role: nextRole,
        updatedAt: Date.now(),
      },
      ...existing.filter((item) => item.slug !== entry.slug),
    ].slice(0, MAX_ITEMS);

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // localStorage is strictly convenience-only.
  }
}
