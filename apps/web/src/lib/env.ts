import { z } from "zod";

const EnvSchema = z.object({
  VITE_API_BASE_URL: z.string().url().default("http://localhost:8080"),
  VITE_SITE_URL: z.string().url().default("http://localhost:5173"),
  VITE_APP_ENV: z.string().default("development"),
  VITE_APP_NAME: z.string().default("Trenching Master"),
});

export const env = EnvSchema.parse(import.meta.env);

