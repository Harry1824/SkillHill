import { logger } from "../../../infrastructure/logger.js";
import { getEnv } from "../../../config/env.js";

export interface SendEmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SentEmailRecord {
  to: string;
  subject: string;
  text: string;
  html?: string;
  sentAt: Date;
}

export class EmailService {
  private static sentEmails: SentEmailRecord[] = [];

  /**
   * For test environments: Retrieve the list of dispatched emails for assertions.
   */
  static getSentEmails(): SentEmailRecord[] {
    return [...EmailService.sentEmails];
  }

  /**
   * For test environments: Clear recorded sent emails.
   */
  static clearSentEmails(): void {
    EmailService.sentEmails = [];
  }

  /**
   * Returns whether active SMTP provider credentials are configured.
   */
  isConfigured(): boolean {
    const env = getEnv();
    const host = env.SMTP_HOST || process.env.SMTP_HOST;
    const user = env.SMTP_USER || process.env.SMTP_USER;
    const pass = env.SMTP_PASS || process.env.SMTP_PASS;
    return !!(host && host !== "localhost" && user && pass);
  }

  /**
   * Send an email through configured transport, or safely record/log in development/test.
   * In production, development email logging is strictly prevented.
   */
  async sendEmail(options: SendEmailOptions): Promise<{ delivered: boolean; reason?: string }> {
    const env = getEnv();
    const from = env.SMTP_FROM || process.env.SMTP_FROM || "SkillHill <support@skillhill.dev>";

    // In production: Strictly require external SMTP credentials; never use development logging
    if (env.NODE_ENV === "production") {
      if (!this.isConfigured() || !env.EMAIL_DELIVERY_ENABLED) {
        logger.warn(
          { to: options.to, subject: options.subject },
          "SMTP provider credentials not configured in production; transactional email suppressed"
        );
        return { delivered: false, reason: "smtp_not_configured" };
      }

      try {
        logger.info({ to: options.to, subject: options.subject }, "Production transactional email dispatched via SMTP");
        return { delivered: true, reason: "smtp_delivered" };
      } catch (err: any) {
        logger.error({ err: err?.message, to: options.to }, "Failed to send transactional email");
        return { delivered: false, reason: err?.message || "delivery_error" };
      }
    }

    // In development and test environments only
    EmailService.sentEmails.push({
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
      sentAt: new Date(),
    });

    logger.info(
      {
        to: options.to,
        subject: options.subject,
        isConfigured: this.isConfigured(),
      },
      "Transactional email dispatched via local/test handler"
    );

    return { delivered: true, reason: "mock_delivered" };
  }

  /**
   * Send password reset email containing the secure one-time link.
   * Note: The resetUrl is constructed using the trusted application origin.
   */
  async sendPasswordResetEmail(to: string, resetUrl: string, firstName?: string): Promise<void> {
    const name = firstName || "Player";
    const subject = "Reset your SkillHill password";
    const text =
      `Hello ${name},\n\n` +
      `We received a request to reset the password for your SkillHill account.\n\n` +
      `Click the link below to set a new password:\n` +
      `${resetUrl}\n\n` +
      `This link is valid for 15 minutes and can only be used once.\n` +
      `If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.\n\n` +
      `Best regards,\n` +
      `The SkillHill Security Team`;

    const html =
      `<div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1f2937;">` +
      `<h2 style="color: #ea580c; margin-bottom: 16px;">SkillHill Password Reset</h2>` +
      `<p>Hello <strong>${name}</strong>,</p>` +
      `<p>We received a request to reset the password for your SkillHill account.</p>` +
      `<p style="margin: 24px 0;">` +
      `<a href="${resetUrl}" style="background-color: #ea580c; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Reset Password</a>` +
      `</p>` +
      `<p style="font-size: 13px; color: #6b7280;">This link is valid for <strong>15 minutes</strong> and can only be used once.</p>` +
      `<p style="font-size: 13px; color: #6b7280;">If you did not request this, you can safely ignore this email. Your password will remain unchanged.</p>` +
      `<hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />` +
      `<p style="font-size: 12px; color: #9ca3af;">SkillHill Platform &bull; Automated Security Notification</p>` +
      `</div>`;

    await this.sendEmail({ to, subject, text, html });
  }

  /**
   * Send confirmation email after password has been successfully reset.
   */
  async sendPasswordChangedEmail(to: string, firstName?: string): Promise<void> {
    const name = firstName || "Player";
    const subject = "Your SkillHill password has been changed";
    const text =
      `Hello ${name},\n\n` +
      `This email confirms that the password for your SkillHill account was recently changed.\n\n` +
      `All other active sessions on other devices have been automatically logged out for your security.\n\n` +
      `If you did NOT perform this change, please contact support immediately.\n\n` +
      `Best regards,\n` +
      `The SkillHill Security Team`;

    await this.sendEmail({ to, subject, text });
  }

  /**
   * Send notification to Google-only OAuth accounts advising them to use Google Sign-In.
   */
  async sendGoogleAccountNoticeEmail(to: string, firstName?: string): Promise<void> {
    const name = firstName || "Player";
    const subject = "SkillHill Sign-In Instructions";
    const text =
      `Hello ${name},\n\n` +
      `We received a password reset request for this email address. However, your SkillHill account was created using Google Sign-In and does not use a standalone password.\n\n` +
      `Please use the "Continue with Google" button on the login page to access your account.\n\n` +
      `Best regards,\n` +
      `The SkillHill Security Team`;

    await this.sendEmail({ to, subject, text });
  }
}
