import type { QueueList } from "./types";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralize spreadsheet formula injection per AGENTS.md.
 * Prefixes cells starting with = + - @ (plus tab/CR) with a single quote.
 */
export function sanitizeCsvCell(value: string): string {
  if (FORMULA_PREFIX_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

/** RFC-4180 quote every CSV field and escape embedded double quotes. */
export function quoteCsvField(value: string): string {
  const safe = sanitizeCsvCell(value);
  return `"${safe.replaceAll('"', '""')}"`;
}

export function formatWhatsAppText(list: Pick<QueueList, "title" | "entries">): string {
  const confirmed = list.entries.filter((entry) => entry.status === "confirmed");
  const waitlisted = list.entries.filter((entry) => entry.status === "waitlisted");

  const lines: string[] = [list.title, ""];

  if (confirmed.length === 0) {
    lines.push("No confirmed entries yet.");
  } else {
    confirmed.forEach((entry, index) => {
      lines.push(`${index + 1}. ${entry.name}`);
    });
  }

  if (waitlisted.length > 0) {
    lines.push("", "Waitlist");
    waitlisted.forEach((entry, index) => {
      lines.push(`${index + 1}. ${entry.name}`);
    });
  }

  return lines.join("\n");
}

export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildCsvContent(list: Pick<QueueList, "entries">): string {
  const confirmed = list.entries.filter((entry) => entry.status === "confirmed");
  const waitlisted = list.entries.filter((entry) => entry.status === "waitlisted");

  const rows: string[] = [
    [quoteCsvField("position"), quoteCsvField("name"), quoteCsvField("status")].join(","),
  ];

  confirmed.forEach((entry, index) => {
    rows.push(
      [
        quoteCsvField(String(index + 1)),
        quoteCsvField(entry.name),
        quoteCsvField("confirmed"),
      ].join(",")
    );
  });

  waitlisted.forEach((entry, index) => {
    rows.push(
      [
        quoteCsvField(String(index + 1)),
        quoteCsvField(entry.name),
        quoteCsvField("waitlisted"),
      ].join(",")
    );
  });

  // UTF-8 BOM ensures Excel/Sheets detect UTF-8 for Hindi and emoji.
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}

export function buildCsvFilename(slug: string): string {
  const safeSlug = slug.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "list";
  return `queueup-${safeSlug}.csv`;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
