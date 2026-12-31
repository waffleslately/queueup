import type { AppErrorCode } from "./types";

const KNOWN_CODES: ReadonlySet<AppErrorCode> = new Set([
  "NOT_FOUND",
  "NOT_ALLOWED",
  "NAME_TAKEN",
  "INVALID_INPUT",
  "CAPACITY_TOO_LOW",
]);

const ERROR_MESSAGES: Record<AppErrorCode, string> = {
  NOT_FOUND: "We could not find that list or entry.",
  NOT_ALLOWED: "You are not allowed to make that change.",
  NAME_TAKEN: "That name is already on this list. Please add an initial.",
  INVALID_INPUT: "Please check your input and try again.",
  CAPACITY_TOO_LOW: "Capacity cannot be lower than the number of confirmed people.",
};

export function extractErrorCode(error: unknown): AppErrorCode | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const record = error as { message?: unknown; details?: unknown };
  const message = typeof record.message === "string" ? record.message.trim() : "";

  if (KNOWN_CODES.has(message as AppErrorCode)) {
    return message as AppErrorCode;
  }

  for (const code of KNOWN_CODES) {
    if (message.includes(code)) {
      return code;
    }
  }

  return null;
}

export function getErrorMessage(error: unknown): string {
  const code = extractErrorCode(error);
  if (code) {
    return ERROR_MESSAGES[code];
  }

  if (error && typeof error === "object" && "message" in error) {
    const raw = (error as { message?: unknown }).message;
    if (typeof raw === "string") {
      if (raw.toLowerCase().includes("anonymous")) {
        return "Anonymous sign-in is disabled or rate-limited. Please try again later.";
      }
      if (raw.toLowerCase().includes("rate limit")) {
        return "Too many requests right now. Please wait a moment and try again.";
      }
      if (raw.trim().length > 0 && raw.length < 160) {
        return raw;
      }
    }
  }

  return "Something went wrong. Please try again.";
}
