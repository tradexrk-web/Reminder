import { describe, it, expect } from "vitest";
import { encryptSecret, decryptSecret } from "../src/utils/crypto";
import { applyPlaceholders } from "../src/services/email.service";

describe("Crypto & Email Placeholder Utilities", () => {
  it("encrypts and decrypts SMTP passwords round-trip", () => {
    const secret = "SuperSecretSmtpPass!@#2026";
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(secret);
  });

  it("replaces dynamic placeholders when present and leaves normal text untouched", () => {
    const html = "<p>Hi {{recipient_name}}, reminder for {{reminder_date}} from {{sender_name}} at {{company_name}}.</p>";
    const rendered = applyPlaceholders(html, {
      recipientName: "Jane Doe",
      senderName: "Alex",
      companyName: "Acme Corp",
      reminderDate: "Dec 15, 2026",
    });
    expect(rendered).toBe(
      "<p>Hi Jane Doe, reminder for Dec 15, 2026 from Alex at Acme Corp.</p>"
    );
  });
});
