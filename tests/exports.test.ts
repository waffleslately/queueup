import { describe, expect, it } from "vitest";
import {
  buildCsvContent,
  buildCsvFilename,
  buildWhatsAppUrl,
  formatWhatsAppText,
  quoteCsvField,
  sanitizeCsvCell,
} from "@/lib/exports";
import type { QueueList } from "@/lib/types";

const trickyList: QueueList = {
  title: 'चाय & Cricket "Match" 🏏',
  description: "Ground 2",
  capacity: 4,
  is_owner: true,
  entries: [
    { id: "1", name: 'Sharma, "Rahul"', status: "confirmed", is_mine: true },
    { id: "2", name: "=cmd|' /C calc'!A0", status: "confirmed", is_mine: false },
    { id: "3", name: "+91 98765", status: "confirmed", is_mine: false },
    { id: "4", name: "प्रिया 🌸", status: "confirmed", is_mine: false },
    { id: "5", name: "@admin", status: "waitlisted", is_mine: false },
    { id: "6", name: "-negative", status: "waitlisted", is_mine: false },
  ],
};

describe("WhatsApp export", () => {
  it("formats title, blank line, confirmed list, and separate Waitlist", () => {
    const text = formatWhatsAppText(trickyList);
    expect(text).toBe(
      [
        'चाय & Cricket "Match" 🏏',
        "",
        '1. Sharma, "Rahul"',
        "2. =cmd|' /C calc'!A0",
        "3. +91 98765",
        "4. प्रिया 🌸",
        "",
        "Waitlist",
        "1. @admin",
        "2. -negative",
      ].join("\n")
    );
  });

  it("omits Waitlist section when nobody is waitlisted", () => {
    const text = formatWhatsAppText({
      title: "Morning Walk",
      entries: [{ id: "1", name: "Asha", status: "confirmed", is_mine: false }],
    });
    expect(text).toBe("Morning Walk\n\n1. Asha");
    expect(text).not.toContain("Waitlist");
  });

  it("builds properly encoded wa.me URL for Hindi, emoji, and symbols", () => {
    const text = formatWhatsAppText(trickyList);
    const url = buildWhatsAppUrl(text);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    const encoded = url.slice("https://wa.me/?text=".length);
    expect(decodeURIComponent(encoded)).toBe(text);
  });
});

describe("CSV export", () => {
  it("neutralizes spreadsheet formula prefixes", () => {
    expect(sanitizeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell("+123")).toBe("'+123");
    expect(sanitizeCsvCell("-123")).toBe("'-123");
    expect(sanitizeCsvCell("@mention")).toBe("'@mention");
    expect(sanitizeCsvCell("\t=1")).toBe("'\t=1");
    expect(sanitizeCsvCell("\r+1")).toBe("'\r+1");
    expect(sanitizeCsvCell("Rahul")).toBe("Rahul");
  });

  it("quotes fields and escapes embedded double quotes", () => {
    expect(quoteCsvField('Sharma, "Rahul"')).toBe('"Sharma, ""Rahul"""');
    expect(quoteCsvField("=1+1")).toBe('"\'=1+1"');
  });

  it("emits UTF-8 BOM, headers, separate numbering, Hindi, emoji, and formula guards", () => {
    const csv = buildCsvContent(trickyList);
    expect(csv.startsWith("\uFEFF")).toBe(true);

    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toEqual([
      '"position","name","status"',
      '"1","Sharma, ""Rahul""","confirmed"',
      '"2","\'=cmd|\' /C calc\'!A0","confirmed"',
      '"3","\'+91 98765","confirmed"',
      '"4","प्रिया 🌸","confirmed"',
      '"1","\'@admin","waitlisted"',
      '"2","\'-negative","waitlisted"',
    ]);
  });

  it("builds safe CSV filenames", () => {
    expect(buildCsvFilename("abc123def456")).toBe("queueup-abc123def456.csv");
    expect(buildCsvFilename("../bad/slug?x=1")).toBe("queueup-badslugx1.csv");
    expect(buildCsvFilename("///")).toBe("queueup-list.csv");
  });
});
