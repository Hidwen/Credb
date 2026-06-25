import jwt from "jsonwebtoken";
import { env, SESSION_MS } from "../config.js";

export type JwtPayload = { sub: string; email: string };

export function signSession(payload: JwtPayload) {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: SESSION_MS / 1000 });
}

export function verifySession(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}
