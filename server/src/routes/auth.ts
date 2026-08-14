import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Router } from "express";
import { prisma } from "../db.js";
import { signSession } from "../auth/jwt.js";
import { verifySession } from "../auth/jwt.js";
import { CLIENT_ORIGIN, env, SERVER_ORIGIN, SESSION_MS } from "../config.js";
import { hashCpin, verifyCpin, generateRandomCpin } from "../auth/cpin.js";
import { sendMail } from "../mail.js";
import type { AuthedRequest } from "../middleware/auth.js";
import { requireAuth, isPremium } from "../middleware/auth.js";
import { z } from "zod";

export const authRouter = Router();

const usesSecureCookies = SERVER_ORIGIN.startsWith("https://");
const sessionCookieOptions = {
  httpOnly: true,
  sameSite: usesSecureCookies ? ("none" as const) : ("lax" as const),
  secure: usesSecureCookies,
  partitioned: usesSecureCookies,
};
const usedLoginTicketIds = new Set<string>();

function googleAuthCallbackUrl() {
  return `${SERVER_ORIGIN}/api/auth/google/callback`;
}

function signLoginTicket(user: { id: string; email: string }) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      p: "login_exchange",
      jti: crypto.randomUUID(),
    },
    env.JWT_SECRET,
    { expiresIn: "60s" },
  );
}

function setSessionCookie(res: import("express").Response, user: { id: string; email: string }) {
  const sessionJwt = signSession({ sub: user.id, email: user.email });
  res.cookie("creadb_session", sessionJwt, {
    ...sessionCookieOptions,
    maxAge: SESSION_MS,
  });
}

authRouter.get("/google", (req, res) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({
      error: "google_oauth_not_configured",
      message: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env (see ENV_KEYS.md).",
    });
  }
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: googleAuthCallbackUrl(),
    response_type: "code",
    scope: ["openid", "email", "profile"].join(" "),
    access_type: "offline",
    prompt: "consent",
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

authRouter.get("/google/callback", async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : null;
  if (!code) return res.redirect(`${CLIENT_ORIGIN}/login?error=oauth`);
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: googleAuthCallbackUrl(),
        grant_type: "authorization_code",
      }),
    });
    const tokens = (await tokenRes.json()) as { access_token?: string; id_token?: string };
    if (!tokens.access_token) throw new Error("no_access_token");
    const ui = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = (await ui.json()) as { sub: string; email: string; name?: string; picture?: string };
    const user = await prisma.user.upsert({
      where: { googleId: profile.sub },
      create: {
        googleId: profile.sub,
        email: profile.email,
        name: profile.name ?? null,
        picture: profile.picture ?? null,
      },
      update: { name: profile.name ?? null, picture: profile.picture ?? null },
    });
    const next = user.cpinHash ? "/" : "/onboarding/cpin";
    const ticket = signLoginTicket(user);
    res.redirect(`${CLIENT_ORIGIN}/auth/callback#ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`);
    } catch (error) {
    console.error("GOOGLE CALLBACK ERROR:", error);

    return res.status(500).json({
      message: "OAuth callback failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

authRouter.post("/exchange", async (req, res) => {
  const schema = z.object({ ticket: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_ticket" });

  try {
    const payload = jwt.verify(parsed.data.ticket, env.JWT_SECRET) as {
      sub?: string;
      email?: string;
      p?: string;
      jti?: string;
    };

    if (payload.p !== "login_exchange" || !payload.sub || !payload.email || !payload.jti) {
      return res.status(401).json({ error: "invalid_ticket" });
    }
    if (usedLoginTicketIds.has(payload.jti)) {
      return res.status(401).json({ error: "ticket_already_used" });
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.email !== payload.email) {
      return res.status(401).json({ error: "invalid_ticket" });
    }

    usedLoginTicketIds.add(payload.jti);
    setTimeout(() => usedLoginTicketIds.delete(payload.jti!), 2 * 60 * 1000).unref();
    setSessionCookie(res, user);
    return res.json({ ok: true, next: user.cpinHash ? "/" : "/onboarding/cpin" });
  } catch {
    return res.status(401).json({ error: "invalid_ticket" });
  }
});

authRouter.post("/logout", (req, res) => {
  res.clearCookie("creadb_session", {
    ...sessionCookieOptions,
  });
  res.json({ ok: true });
});

function userSessionResponse(u: NonNullable<AuthedRequest["user"]>) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    picture: u.picture,
    cpinSet: Boolean(u.cpinHash),
    youtubeLinked: Boolean(u.youtubeRefreshToken),
    youtubeChannelTitle: u.youtubeChannelTitle,
    youtubeChannelThumb: u.youtubeChannelThumb,
    premium: isPremium(u),
    subscriptionEndsAt: u.subscriptionEndsAt,
  };
}

authRouter.get("/session", async (req, res) => {
  const token = typeof req.cookies?.creadb_session === "string" ? req.cookies.creadb_session : null;
  if (!token) return res.json({ authenticated: false });

  try {
    const payload = verifySession(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return res.json({ authenticated: false });
    return res.json({ authenticated: true, ...userSessionResponse(user) });
  } catch {
    return res.json({ authenticated: false });
  }
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const u = req.user!;
  res.json({
    ...userSessionResponse(u),
  });
});

authRouter.post("/cpin/setup", requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({ pin: z.string().regex(/^\d{4}$/) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_pin" });
  if (req.user!.cpinHash) return res.status(400).json({ error: "cpin_already_set" });
  const hash = await hashCpin(parsed.data.pin);
  await prisma.user.update({ where: { id: req.userId! }, data: { cpinHash: hash } });
  res.json({ ok: true });
});

authRouter.post("/cpin/change", requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    currentPin: z.string().regex(/^\d{4}$/),
    newPin: z.string().regex(/^\d{4}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_body" });
  const ok = await verifyCpin(parsed.data.currentPin, req.user!.cpinHash);
  if (!ok) return res.status(400).json({ error: "wrong_pin" });
  const hash = await hashCpin(parsed.data.newPin);
  await prisma.user.update({ where: { id: req.userId! }, data: { cpinHash: hash } });
  res.json({ ok: true });
});

authRouter.post("/cpin/forgot", requireAuth, async (req: AuthedRequest, res) => {
  if (req.user!.cpinOtpSentAt) {
    const diff = Date.now() - req.user!.cpinOtpSentAt.getTime();
    if (diff < 120000) {
      const waitSec = Math.ceil((120000 - diff) / 1000);
      return res.status(429).json({ error: "rate_limit", message: `Please wait ${waitSec} seconds to request a new OTP.` });
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      cpinOtp: otp,
      cpinOtpExpiresAt: otpExpiresAt,
      cpinOtpSentAt: new Date(),
      cpinAttempts: 0,
      cpinLockedUntil: null,
    },
  });

  const mailResult = await sendMail(
    req.user!.email,
    "CreDB — C-PIN Reset OTP",
    `Your 6-digit OTP to reset your C-PIN is: ${otp}\n\nThis OTP is valid for 10 minutes.`,
  );
  if (mailResult.skipped) {
    return res.status(500).json({
      error: "smtp_error",
      message: `Could not send OTP email: ${mailResult.error || "SMTP not configured"}`,
    });
  }
  res.json({ ok: true, message: "OTP sent to your Google email." });
});

authRouter.post("/cpin/reset-with-otp", requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    otp: z.string().regex(/^\d{6}$/),
    newPin: z.string().regex(/^\d{4}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_body" });

  const u = req.user!;
  if (!u.cpinOtp || !u.cpinOtpExpiresAt || u.cpinOtpExpiresAt.getTime() < Date.now()) {
    return res.status(400).json({ error: "otp_expired_or_not_found", message: "OTP is expired or not requested." });
  }

  if (u.cpinOtp !== parsed.data.otp) {
    const nextAttempts = u.cpinAttempts + 1;
    if (nextAttempts >= 5) {
      const lockedUntil = new Date(Date.now() + 120000);
      await prisma.user.update({
        where: { id: req.userId! },
        data: {
          cpinAttempts: 0,
          cpinLockedUntil: lockedUntil,
        },
      });
      return res.status(423).json({ error: "otp_locked", message: "Too many wrong OTP attempts. Try again in 2 minutes.", lockedUntil: lockedUntil.toISOString() });
    }
    await prisma.user.update({
      where: { id: req.userId! },
      data: { cpinAttempts: nextAttempts },
    });
    return res.status(400).json({ error: "invalid_otp", message: `Incorrect OTP. ${5 - nextAttempts} attempts remaining.` });
  }

  const hash = await hashCpin(parsed.data.newPin);
  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      cpinHash: hash,
      cpinOtp: null,
      cpinOtpExpiresAt: null,
      cpinAttempts: 0,
      cpinLockedUntil: null,
    },
  });

  res.json({ ok: true, message: "C-PIN reset successfully." });
});

authRouter.post("/cpin/verify-publish", requireAuth, async (req: AuthedRequest, res) => {
  const u = req.user!;
  if (u.cpinLockedUntil && u.cpinLockedUntil.getTime() > Date.now()) {
    const remainMs = u.cpinLockedUntil.getTime() - Date.now();
    return res.status(423).json({
      error: "locked_out",
      lockedUntil: u.cpinLockedUntil.toISOString(),
      remainMs,
      message: `Locked out. Try again in ${Math.ceil(remainMs / 1000)} seconds.`,
    });
  }

  const schema = z.object({ pin: z.string().regex(/^\d{4}$/) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_pin" });

  const ok = await verifyCpin(parsed.data.pin, u.cpinHash);
  if (!ok) {
    const nextAttempts = u.cpinAttempts + 1;
    if (nextAttempts >= 5) {
      const lockoutDuration = u.cpinLockoutDuration;
      const lockedUntil = new Date(Date.now() + lockoutDuration);
      const nextDuration = lockoutDuration * 2;
      await prisma.user.update({
        where: { id: req.userId! },
        data: {
          cpinAttempts: 0,
          cpinLockedUntil: lockedUntil,
          cpinLockoutDuration: nextDuration,
        },
      });
      return res.status(423).json({
        error: "locked_out",
        lockedUntil: lockedUntil.toISOString(),
        remainMs: lockoutDuration,
        message: `Too many failed attempts. Locked out for ${lockoutDuration / 1000} seconds.`,
      });
    } else {
      await prisma.user.update({
        where: { id: req.userId! },
        data: { cpinAttempts: nextAttempts },
      });
      return res.status(403).json({
        error: "wrong_pin",
        attemptsRemaining: 5 - nextAttempts,
        message: `Incorrect C-PIN. ${5 - nextAttempts} attempts remaining.`,
      });
    }
  }

  // Success: reset attempts and lockouts
  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      cpinAttempts: 0,
      cpinLockedUntil: null,
      cpinLockoutDuration: 60000,
    },
  });

  const publishToken = jwt.sign({ sub: req.userId!, p: "publish" }, env.JWT_SECRET, { expiresIn: "3m" });
  res.json({ ok: true, publishToken });
});
