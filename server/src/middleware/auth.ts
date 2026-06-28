import type { Request, Response, NextFunction } from "express";
import { verifySession } from "../auth/jwt.js";
import { env } from "../config.js";
import { prisma } from "../db.js";

export type AuthedRequest = Request & { userId?: string; user?: Awaited<ReturnType<typeof prisma.user.findUnique>> };

function getToken(req: Request) {
  const c = req.cookies?.creadb_session;
  if (typeof c === "string" && c.length > 0) return c;
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) return h.slice(7);
  return null;
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const token = getToken(req);
    if (!token) return res.status(401).json({ error: "not_authenticated" });
    const payload = verifySession(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return res.status(401).json({ error: "user_not_found" });
    req.userId = user.id;
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "invalid_session" });
  }
}

export function isPremium(user: { email: string; subscriptionEndsAt: Date | null }) {
  if (env.DEV_PREMIUM_EMAIL) {
    const premiumEmails = env.DEV_PREMIUM_EMAIL.split(",").map(e => e.trim().toLowerCase());
    if (premiumEmails.includes(user.email.toLowerCase())) {
      return true;
    }
  }
  if (!user.subscriptionEndsAt) return false;
  return user.subscriptionEndsAt.getTime() > Date.now();
}