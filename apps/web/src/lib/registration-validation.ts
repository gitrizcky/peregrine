import { z } from "zod";

export const normalizedEmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const registrationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: normalizedEmailSchema,
  password: z.string().min(8).max(1024),
});
