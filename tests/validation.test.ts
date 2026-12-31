import { describe, expect, it } from "vitest";
import {
  capacityInputSchema,
  codePointLength,
  createListSchema,
  nameSchema,
} from "@/lib/validation";
import { extractErrorCode, getErrorMessage } from "@/lib/errors";

describe("validation schemas", () => {
  it("trims and collapses whitespace on names", () => {
    expect(nameSchema.parse("  Rahul   Sharma\t")).toBe("Rahul Sharma");
  });

  it("rejects empty or whitespace-only names", () => {
    expect(nameSchema.safeParse("   ").success).toBe(false);
  });

  it("counts Unicode code points for emoji and Hindi", () => {
    const emojiName = "😀".repeat(40);
    expect(codePointLength(emojiName)).toBe(40);
    expect(nameSchema.safeParse(emojiName).success).toBe(true);
    expect(nameSchema.safeParse("😀".repeat(41)).success).toBe(false);

    const hindiName = "राहुल शर्मा 🏏";
    expect(nameSchema.parse(hindiName)).toBe(hindiName);
  });

  it("validates optional capacity strings", () => {
    expect(capacityInputSchema.parse("")).toBeNull();
    expect(capacityInputSchema.parse(" 12 ")).toBe(12);
    expect(capacityInputSchema.safeParse("0").success).toBe(false);
    expect(capacityInputSchema.safeParse("-3").success).toBe(false);
    expect(capacityInputSchema.safeParse("4.5").success).toBe(false);
  });

  it("validates create list payload lengths", () => {
    expect(
      createListSchema.safeParse({
        title: "Sunday Cricket",
        description: "Ground 2, 7 AM",
        capacity: 11,
      }).success
    ).toBe(true);

    expect(
      createListSchema.safeParse({
        title: "a".repeat(81),
        description: "",
        capacity: null,
      }).success
    ).toBe(false);

    expect(
      createListSchema.safeParse({
        title: "Valid",
        description: "d".repeat(301),
        capacity: null,
      }).success
    ).toBe(false);
  });
});

describe("error mapping", () => {
  it("extracts and maps known database error codes", () => {
    expect(extractErrorCode({ message: "NAME_TAKEN" })).toBe("NAME_TAKEN");
    expect(getErrorMessage({ message: "NAME_TAKEN" })).toContain("add an initial");
    expect(extractErrorCode({ message: "CAPACITY_TOO_LOW" })).toBe("CAPACITY_TOO_LOW");
    expect(extractErrorCode({ message: "NOT_ALLOWED" })).toBe("NOT_ALLOWED");
    expect(extractErrorCode({ message: "NOT_FOUND" })).toBe("NOT_FOUND");
    expect(extractErrorCode({ message: "INVALID_INPUT" })).toBe("INVALID_INPUT");
  });
});
