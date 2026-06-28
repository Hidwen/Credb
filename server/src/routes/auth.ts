import jwt from "jsonwebtoken";
import { Router } from "express";
import { prisma } from "../db.js";
import { signSession } from "../auth/jwt.js";
import { env, SESSION_MS } from "../config.js";
import { hashCpin, verifyCpin, generateRandomCpin } from "../auth/cpin.js";
import { sendMail } from "../mail.js";
import type { AuthedRequest } from "../middleware/auth.js";
import { requireAuth, isPremium } from "../middleware/auth.js";
import { z } from "zod";

export const authRouter = Router();

authRouter.get("/google", (req, res) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({
      error: "google_oauth_not_configured",
      message: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env (see ENV_KEYS.md).",
    });
  }
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `https://server-production-ff4f.up.railway.app/api/auth/google/callback`,
    response_type: "code",
    scope: ["openid", "email", "profile"].join(" "),
    access_type: "offline",
    prompt: "consent",
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

authRouter.get("/google/callback", async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : null;
  if (!code) return res.redirect(`${env.CLIENT_ORIGIN}/login?error=oauth`);
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `https://server-production-ff4f.up.railway.app/api/auth/google/callback`,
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
    const jwt = signSession({ sub: user.id, email: user.email });
    res.cookie("creadb_session", jwt, {
      httpOnly: true,
      sameSite: "none",
      secure: true,
      maxAge: SESSION_MS,
    });
    const next = user.cpinHash ? "/" : "/onboarding/cpin";
    res.redirect(`${env.CLIENT_ORIGIN}${next}`);
    } catch (error) {
    console.error("GOOGLE CALLBACK ERROR:", error);

    return res.status(500).json({
      message: "OAuth callback failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

authRouter.post("/logout", (req, res) => {
  res.clearCookie("creadb_session", {
    httpOnly: true,
    sameSite: "none",
    secure: true,
  });
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const u = req.user!;
  res.json({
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
  const newPin = generateRandomCpin();
  const hash = await hashCpin(newPin);
  await prisma.user.update({ where: { id: req.userId! }, data: { cpinHash: hash } });
  await sendMail(
    req.user!.email,
    "CreDB — your new C-PIN",
    `Your new 4-digit C-PIN is: ${newPin}\n\nUse it to confirm publishes. You can change it in account settings after signing in.`,
  );
  res.json({ ok: true, message: "If email is configured, a new C-PIN was sent to your Google email." });
});

authRouter.post("/cpin/verify-publish", requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({ pin: z.string().regex(/^\d{4}$/) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_pin" });
  const ok = await verifyCpin(parsed.data.pin, req.user!.cpinHash);
  if (!ok) return res.status(403).json({ error: "wrong_pin" });
  const publishToken = jwt.sign({ sub: req.userId!, p: "publish" }, env.JWT_SECRET, { expiresIn: "3m" });
  res.json({ ok: true, publishToken });
});
