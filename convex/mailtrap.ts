/**
 * Mailtrap transport over SMTP (nodemailer).
 *
 * Sandbox vs. live is decided by the SMTP credentials, not a mode flag:
 *   - Email Testing: sandbox.smtp.mailtrap.io with the inbox SMTP user/pass
 *   - Email Sending: live.smtp.mailtrap.io with user "api" and the sending
 *     API token as the password
 *
 * Configuration is read from the environment on every send, so rotating
 * credentials is a deployment-variable change only:
 *
 *   MAILTRAP_SMTP_HOST  - SMTP host (defaults to sandbox.smtp.mailtrap.io)
 *   MAILTRAP_SMTP_PORT  - SMTP port (defaults to 2525; 465 uses implicit TLS)
 *   MAILTRAP_SMTP_USER  - SMTP username (required)
 *   MAILTRAP_SMTP_PASS  - SMTP password (required)
 *   MAILTRAP_FROM_EMAIL - sender address (required; live sending needs a
 *                         domain verified in Mailtrap)
 *   MAILTRAP_FROM_NAME  - sender display name (defaults to "Ivent")
 */

import nodemailer from "nodemailer";

export const MAILTRAP_SANDBOX_HOST = "sandbox.smtp.mailtrap.io";
export const MAILTRAP_DEFAULT_PORT = 2525;
export const MAILTRAP_SEND_TIMEOUT_MS = 10_000;

const DEFAULT_FROM_NAME = "Ivent";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type MailtrapEnv = Record<string, string | undefined>;

export interface MailtrapConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}

export type MailtrapConfigResult =
  | { ok: true; config: MailtrapConfig }
  | { ok: false; error: string };

export interface OutboundEmail {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

export interface SmtpMessage {
  from: { address: string; name: string };
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

/** Minimal transport surface so tests can inject a fake. */
export interface SmtpTransport {
  sendMail(message: SmtpMessage): Promise<{ messageId?: string }>;
  close(): void;
}

export interface SendMailtrapOptions {
  env?: MailtrapEnv;
  timeoutMs?: number;
  createTransport?: (config: MailtrapConfig, timeoutMs: number) => SmtpTransport;
}

function readEnv(env: MailtrapEnv, key: string): string {
  return env[key]?.trim() ?? "";
}

export function smtpHost(env: MailtrapEnv = process.env): string {
  return readEnv(env, "MAILTRAP_SMTP_HOST") || MAILTRAP_SANDBOX_HOST;
}

/** The sandbox inbox host means mail is captured, not delivered. */
export function isSandboxEnabled(env: MailtrapEnv = process.env): boolean {
  return smtpHost(env) === MAILTRAP_SANDBOX_HOST;
}

/**
 * Resolve the transport configuration, or explain exactly which variable is
 * missing so the failure lands in the email log instead of a silent drop.
 */
export function resolveMailtrapConfig(
  env: MailtrapEnv = process.env
): MailtrapConfigResult {
  const user = readEnv(env, "MAILTRAP_SMTP_USER");
  if (!user) {
    return { ok: false, error: "MAILTRAP_SMTP_USER is not configured" };
  }

  const pass = readEnv(env, "MAILTRAP_SMTP_PASS");
  if (!pass) {
    return { ok: false, error: "MAILTRAP_SMTP_PASS is not configured" };
  }

  const fromEmail = readEnv(env, "MAILTRAP_FROM_EMAIL");
  if (!fromEmail) {
    return { ok: false, error: "MAILTRAP_FROM_EMAIL is not configured" };
  }
  if (!EMAIL_PATTERN.test(fromEmail)) {
    return {
      ok: false,
      error: `MAILTRAP_FROM_EMAIL is not a valid email address: ${fromEmail}`,
    };
  }

  const portRaw = readEnv(env, "MAILTRAP_SMTP_PORT");
  const port = portRaw ? Number(portRaw) : MAILTRAP_DEFAULT_PORT;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return {
      ok: false,
      error: `MAILTRAP_SMTP_PORT is not a valid port number: ${portRaw}`,
    };
  }

  return {
    ok: true,
    config: {
      host: smtpHost(env),
      port,
      user,
      pass,
      fromEmail,
      fromName: readEnv(env, "MAILTRAP_FROM_NAME") || DEFAULT_FROM_NAME,
    },
  };
}

export function buildSmtpMessage(
  config: MailtrapConfig,
  email: OutboundEmail
): SmtpMessage {
  if (!email.html && !email.text) {
    throw new Error("Mailtrap requires an html or text body");
  }

  return {
    from: { address: config.fromEmail, name: config.fromName },
    to: email.to,
    subject: email.subject,
    ...(email.html ? { html: email.html } : {}),
    ...(email.text ? { text: email.text } : {}),
  };
}

function defaultCreateTransport(
  config: MailtrapConfig,
  timeoutMs: number
): SmtpTransport {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  });
}

/**
 * Send one email through Mailtrap SMTP and return its message id.
 * Throws an Error whose message is safe to persist in the email log.
 */
export async function sendMailtrapEmail(
  email: OutboundEmail,
  options: SendMailtrapOptions = {}
): Promise<{ messageId: string | null }> {
  const resolved = resolveMailtrapConfig(options.env ?? process.env);
  if (!resolved.ok) throw new Error(resolved.error);

  const config = resolved.config;
  const message = buildSmtpMessage(config, email);
  const timeoutMs = options.timeoutMs ?? MAILTRAP_SEND_TIMEOUT_MS;
  const createTransport = options.createTransport ?? defaultCreateTransport;

  const transport = createTransport(config, timeoutMs);
  try {
    const info = await transport.sendMail(message);
    return { messageId: info.messageId ?? null };
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "unknown SMTP error";
    throw new Error(`Mailtrap SMTP send failed: ${detail}`);
  } finally {
    transport.close();
  }
}