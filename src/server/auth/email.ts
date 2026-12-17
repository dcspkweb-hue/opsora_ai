
import "server-only";
import nodemailer from "nodemailer";

function getEmailConfig() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASSWORD,
    EMAIL_FROM,
    APP_URL,
  } = process.env;

  if (
    !SMTP_HOST ||
    !SMTP_PORT ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    !EMAIL_FROM ||
    !APP_URL
  ) {
    throw new Error("Email configuration is incomplete. Check your environment variables.");
  }

  return {
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_SECURE === "true",
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASSWORD,
    },
    from: EMAIL_FROM,
    appUrl: APP_URL.replace(/\/+$/, ""),
  };
}

function createTransporter() {
  const config = getEmailConfig();

  return {
    config,
    transporter: nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.auth,
    }),
  };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

export async function verifySmtpConnection() {
  const { transporter } = createTransporter();
  await transporter.verify();
}

export async function sendVerificationEmail(
  email: string,
  name: string,
  token: string,
) {
  const { config, transporter } = createTransporter();

  const verificationUrl =
    `${config.appUrl}/verify-email?token=${encodeURIComponent(token)}`;

  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verificationUrl);

  await transporter.sendMail({
    from: config.from,
    to: email,
    subject: "Verify your Opsora AI account",
    text: [
      `Hello ${name},`,
      "",
      "Thank you for registering with Opsora AI.",
      "Please verify your email using this link:",
      verificationUrl,
      "",
      "This link expires in 24 hours.",
      "If you did not create this account, you can ignore this email.",
    ].join("\n"),
    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:32px;background:#f4f5f8;font-family:Arial,sans-serif;">
          <div style="max-width:560px;margin:auto;background:#ffffff;padding:36px;border-radius:12px;">
            <h2 style="color:#14243b;">Welcome to Opsora AI</h2>
            <p>Hello ${safeName},</p>
            <p>Thank you for registering. Please verify your email address to activate your account.</p>
            <p style="margin:32px 0;">
              <a href="${safeUrl}"
                 style="background:#d5aa52;color:#14243b;padding:14px 24px;text-decoration:none;border-radius:8px;font-weight:bold;">
                Verify Email Address
              </a>
            </p>
            <p>This link expires in 24 hours.</p>
            <p style="color:#777;font-size:13px;">If you did not create this account, you can ignore this email.</p>
          </div>
        </body>
      </html>
    `,
  });
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  token: string,
) {
  const { config, transporter } = createTransporter();

  const resetUrl =
    `${config.appUrl}/reset-password?token=${encodeURIComponent(token)}`;

  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);

  await transporter.sendMail({
    from: config.from,
    to: email,
    subject: "Reset your Opsora AI password",
    text: [
      `Hello ${name},`,
      "",
      "We received a request to reset your Opsora AI password.",
      "Use this link to choose a new password:",
      resetUrl,
      "",
      "This link expires in 30 minutes.",
      "If you did not request a password reset, ignore this email.",
    ].join("\n"),
    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:32px;background:#f4f5f8;font-family:Arial,sans-serif;">
          <div style="max-width:560px;margin:auto;background:#ffffff;padding:36px;border-radius:12px;">
            <h2 style="color:#14243b;">Password Reset</h2>
            <p>Hello ${safeName},</p>
            <p>We received a request to reset your Opsora AI password.</p>
            <p style="margin:32px 0;">
              <a href="${safeUrl}"
                 style="background:#d5aa52;color:#14243b;padding:14px 24px;text-decoration:none;border-radius:8px;font-weight:bold;">
                Reset Password
              </a>
            </p>
            <p>This link expires in 30 minutes.</p>
            <p style="color:#777;font-size:13px;">If you did not request this, you can safely ignore this email.</p>
          </div>
        </body>
      </html>
    `,
  });
}

export async function sendOrganizationInvitationEmail(
  email: string,
  inviterName: string,
  companyName: string,
  role: string,
  token: string,
) {
  const { config, transporter } = createTransporter();

  const invitationUrl =
    `${config.appUrl}/accept-invitation?token=${encodeURIComponent(token)}`;

  const safeInviter = escapeHtml(inviterName);
  const safeCompany = escapeHtml(companyName);
  const safeRole = escapeHtml(role);
  const safeUrl = escapeHtml(invitationUrl);

  await transporter.sendMail({
    from: config.from,
    to: email,
    subject: `You're invited to join ${companyName} on Opsora AI`,
    text: [
      `Hello,`,
      "",
      `${inviterName} has invited you to join ${companyName} on Opsora AI.`,
      `Your assigned role: ${role}`,
      "",
      "Accept your invitation using this link:",
      invitationUrl,
      "",
      "This invitation expires in 7 days.",
      "If you weren't expecting this invitation, you can ignore this email.",
    ].join("\n"),
    html: `
          <!DOCTYPE html>
          <html>
            <body style="margin:0;padding:32px;background:#f4f5f8;font-family:Arial,sans-serif;">
              <div style="max-width:560px;margin:auto;background:#ffffff;padding:36px;border-radius:12px;">
                <h2 style="color:#14243b;">Organization Invitation</h2>
                <p>Hello,</p>
                <p><strong>${safeInviter}</strong> has invited you to join <strong>${safeCompany}</strong> on Opsora AI.</p>
                <p>Your assigned role: <strong>${safeRole}</strong></p>
                <p style="margin:32px 0;">
                  <a href="${safeUrl}"
                     style="background:#d5aa52;color:#14243b;padding:14px 24px;text-decoration:none;border-radius:8px;font-weight:bold;">
                    Accept Invitation
                  </a>
                </p>
                <p>This invitation expires in 7 days.</p>
                <p style="color:#777;font-size:13px;">If you weren't expecting this invitation, you can ignore this email.</p>
              </div>
            </body>
          </html>
        `,
  });
}
/** Tells the sales inbox about a new landing-page enquiry. Goes to LEAD_NOTIFY_EMAIL, or EMAIL_FROM if that is not set. */
export async function sendLeadNotificationEmail(lead: {
  name: string;
  email: string;
  phone: string | null;
  company: string;
  teamSize: string | null;
  interest: string | null;
  message: string | null;
}) {
  const { config, transporter } = createTransporter();
  const rows: [string, string | null][] = [
    ["Name", lead.name],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Company", lead.company],
    ["Team size", lead.teamSize],
    ["Interested in", lead.interest],
    ["Message", lead.message],
  ];
  const filled = rows.filter((r): r is [string, string] => !!r[1]);

  await transporter.sendMail({
    from: config.from,
    to: process.env.LEAD_NOTIFY_EMAIL || config.from,
    replyTo: lead.email,
    subject: `New Opsora AI enquiry: ${lead.company}`,
    text: filled.map(([k, v]) => `${k}: ${v}`).join("\n"),
    html: `<div style="font-family:Arial,sans-serif;max-width:560px">
      <h2 style="color:#28245f">New Opsora AI enquiry</h2>
      <table cellpadding="6" style="border-collapse:collapse">
        ${filled.map(([k, v]) => `<tr><td style="color:#666;vertical-align:top"><b>${escapeHtml(k)}</b></td><td>${escapeHtml(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}
      </table>
      <p style="color:#777;font-size:13px">Reply to this email to answer ${escapeHtml(lead.name)} directly.</p>
    </div>`,
  });
}
