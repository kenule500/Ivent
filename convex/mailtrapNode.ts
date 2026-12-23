"use node";

import nodemailer from "nodemailer";
import {
  MAILTRAP_SEND_TIMEOUT_MS,
  buildSmtpMessage,
  resolveMailtrapConfig,
  type MailtrapConfig,
  type MailtrapEnv,
  type OutboundEmail,
  type SmtpMessage,
} from "./mailtrap";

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