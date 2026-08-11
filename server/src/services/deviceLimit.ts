import { Request } from "express";
import { prisma } from "../db.js";
import { isPremium } from "../middleware/auth.js";

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || "unknown-ip";
}

function formatDuration(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
  return [
    hours.toString().padStart(2, "0"),
    minutes.toString().padStart(2, "0"),
    seconds.toString().padStart(2, "0"),
  ].join(":");
}

export async function checkCreditLimits(
  req: Request & { user?: any },
  type: "chat" | "report",
): Promise<{ ok: boolean; error?: string; message?: string }> {
  const u = req.user;
  if (!u) return { ok: false, error: "unauthenticated", message: "Session required." };
  if (isPremium(u)) return { ok: true };

  const deviceId = req.headers["x-device-id"] as string | undefined;
  if (!deviceId || typeof deviceId !== "string" || deviceId.trim() === "") {
    return {
      ok: false,
      error: "device_id_required",
      message: "Device verification failed. Please enable localStorage and cookies.",
    };
  }

  const clientIp = getClientIp(req);
  const now = new Date();

  // Find records matching deviceId or ipAddress
  const deviceRecord = await prisma.deviceLimit.findUnique({
    where: { deviceId },
  });

  const ipRecords = clientIp !== "unknown-ip"
    ? await prisma.deviceLimit.findMany({
        where: {
          OR: [
            { id: deviceRecord?.id },
            {
              // Check if any device limit record has the same IP address
              // and has active lockout limit
              id: { not: deviceRecord?.id ?? "" },
              chatCount: type === "chat" ? { gte: 3 } : undefined,
              chatResetAt: type === "chat" ? { gt: now } : undefined,
              reportCount: type === "report" ? { gte: 1 } : undefined,
              reportResetAt: type === "report" ? { gt: now } : undefined,
            },
          ],
        },
      })
    : deviceRecord ? [deviceRecord] : [];

  // 1. Check IP lockout first (excluding current deviceId to prevent conflicts)
  for (const rec of ipRecords) {
    if (rec.deviceId !== deviceId) {
      if (type === "chat" && rec.chatCount >= 3 && rec.chatResetAt && rec.chatResetAt.getTime() > now.getTime()) {
        const diff = rec.chatResetAt.getTime() - now.getTime();
        return {
          ok: false,
          error: "ip_limit_reached",
          message: `Someone from your IP already used free tier today. Try again in ${formatDuration(diff)}.`,
        };
      }
      if (type === "report" && rec.reportCount >= 1 && rec.reportResetAt && rec.reportResetAt.getTime() > now.getTime()) {
        const diff = rec.reportResetAt.getTime() - now.getTime();
        return {
          ok: false,
          error: "ip_limit_reached",
          message: `Someone from your IP already used free tier today. Try again in ${formatDuration(diff)}.`,
        };
      }
    }
  }

  // 2. Check Device lockout
  if (deviceRecord) {
    if (type === "chat") {
      const freshWindow = !deviceRecord.chatResetAt || deviceRecord.chatResetAt.getTime() <= now.getTime();
      const count = freshWindow ? 0 : deviceRecord.chatCount;
      if (count >= 3) {
        const diff = deviceRecord.chatResetAt!.getTime() - now.getTime();
        return {
          ok: false,
          error: "device_limit_reached",
          message: `Someone from your device already used free tier today. Try again in ${formatDuration(diff)}.`,
        };
      }
    } else {
      const freshWindow = !deviceRecord.reportResetAt || deviceRecord.reportResetAt.getTime() <= now.getTime();
      const count = freshWindow ? 0 : deviceRecord.reportCount;
      if (count >= 1) {
        const diff = deviceRecord.reportResetAt!.getTime() - now.getTime();
        return {
          ok: false,
          error: "device_limit_reached",
          message: `Someone from your device already used free tier today. Try again in ${formatDuration(diff)}.`,
        };
      }
    }
  }

  return { ok: true };
}

export async function consumeCredit(
  req: Request & { user?: any },
  type: "chat" | "report",
) {
  const u = req.user;
  if (!u || isPremium(u)) return;

  const deviceId = req.headers["x-device-id"] as string;
  const clientIp = getClientIp(req);
  const now = new Date();

  // Find or create device record
  const record = await prisma.deviceLimit.findUnique({ where: { deviceId } });
  const resetWindow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  if (type === "chat") {
    if (!record) {
      await prisma.deviceLimit.create({
        data: {
          deviceId,
          chatCount: 1,
          chatResetAt: resetWindow,
        },
      });
    } else {
      const freshWindow = !record.chatResetAt || record.chatResetAt.getTime() <= now.getTime();
      await prisma.deviceLimit.update({
        where: { id: record.id },
        data: {
          chatCount: freshWindow ? 1 : record.chatCount + 1,
          chatResetAt: freshWindow ? resetWindow : record.chatResetAt,
        },
      });
    }
  } else {
    if (!record) {
      await prisma.deviceLimit.create({
        data: {
          deviceId,
          reportCount: 1,
          reportResetAt: resetWindow,
        },
      });
    } else {
      const freshWindow = !record.reportResetAt || record.reportResetAt.getTime() <= now.getTime();
      await prisma.deviceLimit.update({
        where: { id: record.id },
        data: {
          reportCount: freshWindow ? 1 : record.reportCount + 1,
          reportResetAt: freshWindow ? resetWindow : record.reportResetAt,
        },
      });
    }
  }
}
