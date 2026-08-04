import { Router } from "express";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../db.js";

export const notificationsRouter = Router();
const notificationModel = (prisma as any).notification;

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  meta: string | null;
  seenAt: Date | null;
  createdAt: Date;
};

notificationsRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const items = (await notificationModel.findMany({
    where: { userId: req.userId! },
    orderBy: { createdAt: "desc" },
    take: 25,
  })) as NotificationRow[];
  const unreadCount = items.filter((n) => !n.seenAt).length;
  return res.json({
    unreadCount,
    items: items.map((n: NotificationRow) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      meta: n.meta ? safeJson(n.meta) : null,
      seenAt: n.seenAt,
      createdAt: n.createdAt,
    })),
  });
});

notificationsRouter.post("/mark-read", requireAuth, async (req: AuthedRequest, res) => {
  await notificationModel.updateMany({
    where: { userId: req.userId!, seenAt: null },
    data: { seenAt: new Date() },
  });
  return res.json({ ok: true });
});

function safeJson(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
