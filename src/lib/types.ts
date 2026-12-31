export type EntryStatus = "confirmed" | "waitlisted";

export interface ListEntry {
  id: string;
  name: string;
  status: EntryStatus;
  is_mine: boolean;
}

export interface QueueList {
  title: string;
  description: string;
  capacity: number | null;
  is_owner: boolean;
  entries: ListEntry[];
}

export interface SavedListRef {
  slug: string;
  title: string;
  role: "organizer" | "participant";
  updatedAt: number;
}

export type AppErrorCode =
  | "NOT_FOUND"
  | "NOT_ALLOWED"
  | "NAME_TAKEN"
  | "INVALID_INPUT"
  | "CAPACITY_TOO_LOW";
