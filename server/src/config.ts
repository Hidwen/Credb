import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().default("file:./dev.db"),
  PORT: z.coerce.number().default(3001),
  CLIENT_ORIGIN: z.string().default("https://credb.vercel.app"),
  JWT_SECRET: z.string().min(16).default("dev-only-change-me-please-123456"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  YOUTUBE_CLIENT_ID: z.string().optional(),
  YOUTUBE_CLIENT_SECRET: z.string().optional(),
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_CLIENT_SECRET: z.string().optional(),
  PAYPAL_WEBHOOK_ID: z.string().optional(),
  PAYPAL_BASE_URL: z.string().default("https://api-m.paypal.com"),
  PAYPAL_SANDBOX_BASE_URL: z.string().default("https://api-m.sandbox.paypal.com"),
  PAYPAL_RETURN_URL: z.string().optional(),
  PAYPAL_CANCEL_URL: z.string().optional(),
  NVIDIA_API_KEY: z.string().optional(),
  NVIDIA_API_KEY_2: z.string().optional(),
  NVIDIA_API_KEY_3: z.string().optional(),
  NVIDIA_API_KEY_4: z.string().optional(),
  NVIDIA_API_KEY_5: z.string().optional(),
  NVIDIA_MODEL: z.string().default("openai/gpt-oss-120b"),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  /** Local dev: grant premium to one or more Google account emails. Separate multiple emails with commas. Leave empty in production. */
  DEV_PREMIUM_EMAIL: z.string().optional(),
  PRICE_TRIAL_USD: z.coerce.number().default(1),
  PRICE_WEEKLY_USD: z.coerce.number().default(5.99),
  PRICE_MONTHLY_USD: z.coerce.number().default(19.99),
  PRICE_YEARLY_USD: z.coerce.number().default(199),
});



export const env = envSchema.parse(process.env);

export const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
