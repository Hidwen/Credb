import nodemailer from "nodemailer";
import { env } from "./config.js";

export async function sendMail(to: string, subject: string, text: string) {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    console.info("[mail:skipped]", { to, subject, text });
    return { skipped: true as const };
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    secure: false,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: env.EMAIL_FROM ?? env.SMTP_USER,
    to,
    subject,
    text,
  });
  return { skipped: false as const };
}
