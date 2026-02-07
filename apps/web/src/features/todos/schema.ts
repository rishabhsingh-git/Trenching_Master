import { z } from "zod";

export const TodoSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  completed: z.boolean(),
  createdAt: z.string(),
});

export const TodoInputSchema = z.object({
  title: z.string().min(3, "Title should be at least 3 characters"),
  description: z.string().optional(),
  completed: z.boolean().optional(),
});

