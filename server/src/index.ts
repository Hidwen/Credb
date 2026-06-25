import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config.js";
import { authRouter } from "./routes/auth.js";
import { billingRouter, handleStripeWebhook } from "./routes/billing.js";
import { youtubeRouter } from "./routes/youtube.js";
import { thivaRouter } from "./routes/thiva.js";
import { analyticsRouter } from "./routes/analytics.js";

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
app.post("/api/billing/webhook", express.raw({ type: "application/json" }), handleStripeWebhook);
// YouTube resumable uploads are binary; declare before global body parsers to ensure raw streaming.
app.post(
  "/api/youtube/resumable/upload",
  (req, res, next) => next(),
);
// Default JSON body limit
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "creadb-server" }));

app.use("/api/auth", authRouter);
app.use("/api/billing", billingRouter);

app.use("/api/youtube", youtubeRouter);

app.use("/api/thiva", thivaRouter);
app.use("/api/analytics", analyticsRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "internal_error" });
});

app.listen(env.PORT, () => {
  console.log(`CreDB server http://localhost:${env.PORT}`);
});
