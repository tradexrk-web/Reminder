import nodemailer from "nodemailer";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { decryptSecret } from "../utils/crypto";

export interface ResolvedSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  senderName: string;
  senderEmail: string;
}

export interface SendEmailPayload {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html: string;
  placeholders?: {
    recipientName?: string;
    senderName?: string;
    companyName?: string;
    reminderDate?: string;
  };
}

export interface EmailSendResult {
  accepted: boolean;
  messageId?: string;
  smtpResponse?: string;
  acceptedRecipients: string[];
  rejectedRecipients: string[];
  errorMessage?: string;
}

export async function getActiveSmtpConfig(): Promise<ResolvedSmtpConfig> {
  const dbSettings = await prisma.smtpSettings.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: "desc" },
  });

  if (dbSettings && dbSettings.host) {
    let password = "";
    if (dbSettings.encryptedPassword) {
      password = decryptSecret(dbSettings.encryptedPassword);
    }
    return {
      host: dbSettings.host,
      port: dbSettings.port,
      secure: dbSettings.secure,
      username: dbSettings.username,
      password,
      senderName: dbSettings.senderName,
      senderEmail: dbSettings.senderEmail,
    };
  }

  if (env.SMTP_HOST) {
    return {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      username: env.SMTP_USER,
      password: env.SMTP_PASS,
      senderName: env.SMTP_FROM_NAME,
      senderEmail: env.SMTP_FROM_EMAIL,
    };
  }

  throw new Error(
    "SMTP is not configured. Please configure SMTP settings in Admin Settings or environment variables."
  );
}

function createTransporter(config: ResolvedSmtpConfig) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth:
      config.username || config.password
        ? {
            user: config.username,
            pass: config.password,
          }
        : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
}

export function applyPlaceholders(
  content: string,
  placeholders?: SendEmailPayload["placeholders"]
): string {
  if (!placeholders) return content;

  const replacements: Record<string, string> = {
    "{{recipient_name}}": placeholders.recipientName ?? "Valued Contact",
    "{{sender_name}}": placeholders.senderName ?? "Team",
    "{{company_name}}": placeholders.companyName ?? "Reminder CRM",
    "{{reminder_date}}": placeholders.reminderDate ?? "",
  };

  let rendered = content;
  for (const [token, value] of Object.entries(replacements)) {
    rendered = rendered.split(token).join(value);
  }
  return rendered;
}

export async function sendEmailViaSmtp(
  payload: SendEmailPayload
): Promise<EmailSendResult> {
  try {
    if (!payload.to || payload.to.length === 0) {
      return {
        accepted: false,
        acceptedRecipients: [],
        rejectedRecipients: [],
        errorMessage: "At least one 'To' recipient is required.",
      };
    }

    const config = await getActiveSmtpConfig();
    const transporter = createTransporter(config);

    const renderedSubject = applyPlaceholders(
      payload.subject,
      payload.placeholders
    );
    const renderedHtml = applyPlaceholders(payload.html, payload.placeholders);

    const info = await transporter.sendMail({
      from: `"${config.senderName}" <${config.senderEmail}>`,
      to: payload.to.join(", "),
      cc: payload.cc && payload.cc.length > 0 ? payload.cc.join(", ") : undefined,
      bcc:
        payload.bcc && payload.bcc.length > 0
          ? payload.bcc.join(", ")
          : undefined,
      subject: renderedSubject,
      html: renderedHtml,
    });

    const acceptedList = (info.accepted || []).map(String);
    const rejectedList = (info.rejected || []).map(String);

    // Only treat as accepted if SMTP accepted at least one recipient and did not reject all
    const isAccepted = acceptedList.length > 0 && rejectedList.length === 0;

    return {
      accepted: isAccepted,
      messageId: info.messageId,
      smtpResponse: info.response,
      acceptedRecipients: acceptedList,
      rejectedRecipients: rejectedList,
      errorMessage: isAccepted
        ? undefined
        : `SMTP rejected recipients: ${rejectedList.join(", ") || "unknown"}`,
    };
  } catch (error) {
    return {
      accepted: false,
      acceptedRecipients: [],
      rejectedRecipients: [],
      errorMessage: (error as Error).message || "Unknown SMTP error",
    };
  }
}

export async function testSmtpConnection(
  config: ResolvedSmtpConfig
): Promise<{ success: boolean; message: string }> {
  try {
    const transporter = createTransporter(config);
    await transporter.verify();
    return { success: true, message: "SMTP connection verified successfully." };
  } catch (error) {
    return {
      success: false,
      message: (error as Error).message || "SMTP connection verification failed.",
    };
  }
}

export async function sendTestEmail(
  config: ResolvedSmtpConfig,
  toEmail: string
): Promise<{ success: boolean; message: string; smtpResponse?: string }> {
  try {
    const transporter = createTransporter(config);
    const info = await transporter.sendMail({
      from: `"${config.senderName}" <${config.senderEmail}>`,
      to: toEmail,
      subject: "Reminder CRM — SMTP Test Email",
      html: "<p>This is a test email from <strong>Reminder CRM</strong> confirming your SMTP configuration is working properly.</p>",
    });

    const accepted = (info.accepted || []).map(String);
    if (accepted.length === 0) {
      return {
        success: false,
        message: "SMTP server did not accept the test recipient.",
        smtpResponse: info.response,
      };
    }

    return {
      success: true,
      message: `Test email sent to ${toEmail}.`,
      smtpResponse: info.response,
    };
  } catch (error) {
    return {
      success: false,
      message: (error as Error).message || "Failed to send test email.",
    };
  }
}
