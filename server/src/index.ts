import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config.js";
import { authRouter } from "./routes/auth.js";
import { billingRouter } from "./routes/billing.js";
import { youtubeRouter } from "./routes/youtube.js";
import { thivaRouter } from "./routes/thiva.js";
import { analyticsRouter } from "./routes/analytics.js";
import { notificationsRouter } from "./routes/notifications.js";

import { rateLimit } from "express-rate-limit";

const app = express();
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use("/api/billing/paypal/webhook", express.raw({ type: "application/json" }));
// Default JSON body limit
app.use(express.json({ limit: "12mb" }));

// General rate limiter for all endpoints (except webhooks)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 300, // Limit each IP to 300 requests per 15 minutes
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "too_many_requests", message: "Too many requests. Please try again later." },
});

// Stricter rate limiter for authentication routes (login, OTP generation)
const authLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  limit: 30, // Limit each IP to 30 authentication requests per 5 minutes
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "auth_rate_limit", message: "Too many auth requests. Please try again in a few minutes." },
});

// Apply rate limiters
app.use("/api", (req, res, next) => {
  if (req.path === "/billing/paypal/webhook") return next();
  return generalLimiter(req, res, next);
});

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "creadb-server" }));

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/billing", billingRouter);
app.use("/api/youtube", youtubeRouter);
app.use("/api/thiva", thivaRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/notifications", notificationsRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "internal_error" });
});

app.listen(env.PORT, () => {
  console.log(`CreDB server http://localhost:${env.PORT}`);
});
