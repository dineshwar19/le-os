import { z } from "zod";

/** A URL that must use http or https. Blocks `javascript:`, `data:`, etc. from being stored and rendered as links. */
export const httpUrlSchema = z
  .string()
  .url()
  .max(2048)
  .refine((value) => /^https?:\/\//i.test(value), { message: "URL must start with http:// or https://" });
