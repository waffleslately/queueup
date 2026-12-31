import { z } from "zod";

export const NAME_MIN = 1;
export const NAME_MAX = 40;
export const TITLE_MIN = 1;
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 300;

/** Collapse inner whitespace and trim, matching public.clean_display_text in SQL. */
export function cleanDisplayText(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

/** Count Unicode code points to match Postgres char_length() for emoji and Hindi. */
export function codePointLength(input: string): number {
  return Array.from(input).length;
}

export const nameSchema = z
  .string()
  .transform(cleanDisplayText)
  .refine((val) => codePointLength(val) >= NAME_MIN, {
    message: "Please enter a name.",
  })
  .refine((val) => codePointLength(val) <= NAME_MAX, {
    message: `Name must be at most ${NAME_MAX} characters.`,
  });

export const titleSchema = z
  .string()
  .transform(cleanDisplayText)
  .refine((val) => codePointLength(val) >= TITLE_MIN, {
    message: "Please enter a list title.",
  })
  .refine((val) => codePointLength(val) <= TITLE_MAX, {
    message: `Title must be at most ${TITLE_MAX} characters.`,
  });

export const descriptionSchema = z
  .string()
  .transform((val) => val.trim())
  .refine((val) => codePointLength(val) <= DESCRIPTION_MAX, {
    message: `Description must be at most ${DESCRIPTION_MAX} characters.`,
  });

export const capacityInputSchema = z
  .string()
  .transform((val) => val.trim())
  .refine((val) => val === "" || /^\d+$/.test(val), {
    message: "Capacity must be a whole number greater than 0.",
  })
  .transform((val) => (val === "" ? null : Number(val)))
  .refine((val) => val === null || (Number.isSafeInteger(val) && val > 0 && val <= 100_000), {
    message: "Capacity must be a whole number greater than 0.",
  });

export const capacitySchema = z
  .number()
  .int("Capacity must be a whole number.")
  .positive("Capacity must be greater than 0.")
  .max(100_000, "Capacity is too large.")
  .nullable();

export const createListSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  capacity: capacitySchema,
});

export const updateListSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  capacity: capacitySchema,
});

export const entryStatusSchema = z.enum(["confirmed", "waitlisted"]);

export const listEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  status: entryStatusSchema,
  is_mine: z.boolean(),
});

export const queueListSchema = z.object({
  title: z.string(),
  description: z.string(),
  capacity: z.number().int().positive().nullable(),
  is_owner: z.boolean(),
  entries: z.array(listEntrySchema),
});
