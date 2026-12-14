import { Router, Request, Response } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate, authorize } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";
import { decryptSecret, encryptSecret } from "../utils/crypto";
import { sendTestEmail, testSmtpConnection } from "../services/email.service";
import { recordAuditLog } from "../services/audit.service";

const router = Router();

const accountSettingsSchema = z.object({
  name: z.string().min(2).optional(),
  timezone: z.string().min(1).optional(),
  dateFormat: z.string().min(1).optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  notifyOnSent: z.boolean().optional(),
  notifyOnFailed: z.boolean().optional(),
  notifyOnOverdue: z.boolean().optional(),
});

const smtpSettingsSchema = z.object({
  host: z.string().min(1, "SMTP Host is required"),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean().default(false),
  username: z.string().default(""),
  password: z.string().optional(), // Omit to preserve existing encrypted password
  senderName: z.string().min(1, "Sender Name is required"),
  senderEmail: z.string().email("Valid Sender Email is required"),
  isActive: z.boolean().default(true),
});

const testEmailSchema = z.object({
  toEmail: z.string().email("Valid recipient email is required"),
  host: z.string().optional(),
  port: z.coerce.number().int().optional(),
  secure: z.boolean().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
  senderName: z.string().optional(),
  senderEmail: z.string().email().optional(),
});

// Update current user's account & general preferences
router.patch(
  "/account",
  authenticate,
  validateBody(accountSettingsSchema),
  async (req: Request, res: Response) => {
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: req.body,
      include: { role: true },
    });

    return sendSuccess(
      res,
      {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role.name,
        timezone: updated.timezone,
        dateFormat: updated.dateFormat,
        timeFormat: updated.timeFormat,
        notifyOnSent: updated.notifyOnSent,
        notifyOnFailed: updated.notifyOnFailed,
        notifyOnOverdue: updated.notifyOnOverdue,
      },
      "Account settings updated"
    );
  }
);

// Get SMTP settings (Admin only, NEVER returns encryptedPassword or plaintext password)
router.get(
  "/smtp",
  authenticate,
  authorize(RoleName.ADMIN),
  async (_req: Request, res: Response) => {
    const settings = await prisma.smtpSettings.findFirst({
      orderBy: { updatedAt: "desc" },
    });

    if (!settings) {
      return sendSuccess(res, null);
    }

    return sendSuccess(res, {
      id: settings.id,
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      username: settings.username,
      hasPassword: Boolean(settings.encryptedPassword),
      senderName: settings.senderName,
      senderEmail: settings.senderEmail,
      isActive: settings.isActive,
      lastTestedAt: settings.lastTestedAt,
      lastTestStatus: settings.lastTestStatus,
      updatedAt: settings.updatedAt,
    });
  }
);

// Save SMTP settings (Admin only, encrypts password)
router.put(
  "/smtp",
  authenticate,
  authorize(RoleName.ADMIN),
  validateBody(smtpSettingsSchema),
  async (req: Request, res: Response) => {
    const data = req.body as z.infer<typeof smtpSettingsSchema>;
    const existing = await prisma.smtpSettings.findFirst({
      orderBy: { updatedAt: "desc" },
    });

    let encryptedPassword = existing?.encryptedPassword ?? "";
    if (data.password && data.password.trim().length > 0) {
      encryptedPassword = encryptSecret(data.password);
    }

    const saved = existing
      ? await prisma.smtpSettings.update({
          where: { id: existing.id },
          data: {
            host: data.host,
            port: data.port,
            secure: data.secure,
            username: data.username,
            encryptedPassword,
            senderName: data.senderName,
            senderEmail: data.senderEmail,
            isActive: data.isActive,
          },
        })
      : await prisma.smtpSettings.create({
          data: {
            host: data.host,
            port: data.port,
            secure: data.secure,
            username: data.username,
            encryptedPassword,
            senderName: data.senderName,
            senderEmail: data.senderEmail,
            isActive: data.isActive,
          },
        });

    await recordAuditLog({
      userId: req.user!.id,
      action: "SMTP_SETTINGS_UPDATED",
      entityType: "SmtpSettings",
      entityId: saved.id,
      details: { host: saved.host, port: saved.port, isActive: saved.isActive },
      ipAddress: req.ip,
    });

    return sendSuccess(
      res,
      {
        id: saved.id,
        host: saved.host,
        port: saved.port,
        secure: saved.secure,
        username: saved.username,
        hasPassword: Boolean(saved.encryptedPassword),
        senderName: saved.senderName,
        senderEmail: saved.senderEmail,
        isActive: saved.isActive,
      },
      "SMTP settings saved"
    );
  }
);

// Test SMTP connection (Admin only)
router.post(
  "/smtp/test-connection",
  authenticate,
  authorize(RoleName.ADMIN),
  async (req: Request, res: Response) => {
    const existing = await prisma.smtpSettings.findFirst({
      orderBy: { updatedAt: "desc" },
    });

    const body = req.body || {};
    const host = body.host || existing?.host;
    const port = body.port ? Number(body.port) : existing?.port ?? 587;
    const secure = body.secure !== undefined ? Boolean(body.secure) : existing?.secure ?? false;
    const username = body.username !== undefined ? body.username : existing?.username ?? "";
    const password =
      body.password && body.password.length > 0
        ? body.password
        : existing?.encryptedPassword
        ? decryptSecret(existing.encryptedPassword)
        : "";
    const senderName = body.senderName || existing?.senderName || "Reminder CRM";
    const senderEmail = body.senderEmail || existing?.senderEmail || "noreply@example.com";

    if (!host) {
      return sendError(res, "SMTP Host is required to test connection", 400);
    }

    const result = await testSmtpConnection({
      host,
      port,
      secure,
      username,
      password,
      senderName,
      senderEmail,
    });

    if (existing) {
      await prisma.smtpSettings.update({
        where: { id: existing.id },
        data: {
          lastTestedAt: new Date(),
          lastTestStatus: result.success ? "SUCCESS" : `FAILED: ${result.message}`,
        },
      });
    }

    if (!result.success) {
      return sendError(res, result.message, 400);
    }

    return sendSuccess(res, result, result.message);
  }
);

// Send a test email (Admin only)
router.post(
  "/smtp/send-test",
  authenticate,
  authorize(RoleName.ADMIN),
  validateBody(testEmailSchema),
  async (req: Request, res: Response) => {
    const data = req.body as z.infer<typeof testEmailSchema>;
    const existing = await prisma.smtpSettings.findFirst({
      orderBy: { updatedAt: "desc" },
    });

    const host = data.host || existing?.host;
    if (!host) {
      return sendError(res, "SMTP Host is required to send a test email", 400);
    }

    const password =
      data.password && data.password.length > 0
        ? data.password
        : existing?.encryptedPassword
        ? decryptSecret(existing.encryptedPassword)
        : "";

    const result = await sendTestEmail(
      {
        host,
        port: data.port ?? existing?.port ?? 587,
        secure: data.secure ?? existing?.secure ?? false,
        username: data.username ?? existing?.username ?? "",
        password,
        senderName: data.senderName ?? existing?.senderName ?? "Reminder CRM",
        senderEmail: data.senderEmail ?? existing?.senderEmail ?? "noreply@example.com",
      },
      data.toEmail
    );

    if (!result.success) {
      return sendError(res, result.message, 400);
    }

    return sendSuccess(res, result, result.message);
  }
);

export default router;
