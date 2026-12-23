import { describe, expect, test, vi } from "vitest";
import {
  MAILTRAP_DEFAULT_PORT,
  MAILTRAP_SANDBOX_HOST,
  buildSmtpMessage,
  isSandboxEnabled,
  resolveMailtrapConfig,
  type MailtrapConfig,
  type SmtpMessage,
} from "../../convex/mailtrap";
import {
  sendMailtrapEmail,
  type SmtpTransport,
} from "../../convex/mailtrapNode";

const sandboxEnv = {
  MAILTRAP_SMTP_USER: "inbox-user",
  MAILTRAP_SMTP_PASS: "inbox-pass",
  MAILTRAP_FROM_EMAIL: "no-reply@ivent.test",
};

const liveEnv = {
  ...sandboxEnv,
  MAILTRAP_SMTP_HOST: "live.smtp.mailtrap.io",
  MAILTRAP_SMTP_PORT: "587",
};

const email = {
  to: "recipient@example.com",
  subject: "You've been invited",
  html: "<p>Hello</p>",
  text: "Hello",
};

function fakeTransport(messageId = "msg-1") {
  const sent: SmtpMessage[] = [];
  const transport: SmtpTransport = {
    sendMail: vi.fn(async (message: SmtpMessage) => {
      sent.push(message);
      return { messageId };
    }),
    close: vi.fn(),
  };
  return { transport, sent };
}

function resolvedConfig(env: Record<string, string>): MailtrapConfig {
  const resolved = resolveMailtrapConfig(env);
  if (!resolved.ok) throw new Error("expected a resolved config");
  return resolved.config;
}

describe("Mailtrap SMTP transport", () => {
  test("defaults to the sandbox host and port and the Ivent sender name", () => {
    const resolved = resolveMailtrapConfig(sandboxEnv);

    expect(resolved).toEqual({
      ok: true,
      config: {
        host: MAILTRAP_SANDBOX_HOST,
        port: MAILTRAP_DEFAULT_PORT,
        user: "inbox-user",
        pass: "inbox-pass",
        fromEmail: "no-reply@ivent.test",
        fromName: "Ivent",
      },
    });
    expect(isSandboxEnabled(sandboxEnv)).toBe(true);
  });

  test("live sending is chosen by host and credentials, not a mode flag", () => {
    const config = resolvedConfig({
      ...liveEnv,
      MAILTRAP_FROM_NAME: "Ivent Events",
    });

    expect(config.host).toBe("live.smtp.mailtrap.io");
    expect(config.port).toBe(587);
    expect(config.fromName).toBe("Ivent Events");
    expect(isSandboxEnabled(liveEnv)).toBe(false);
  });

  test("rejects missing credentials, a malformed sender, and a bad port", () => {
    expect(resolveMailtrapConfig({ ...sandboxEnv, MAILTRAP_SMTP_USER: " " }))
      .toEqual({ ok: false, error: "MAILTRAP_SMTP_USER is not configured" });

    expect(resolveMailtrapConfig({ ...sandboxEnv, MAILTRAP_SMTP_PASS: "" }))
      .toEqual({ ok: false, error: "MAILTRAP_SMTP_PASS is not configured" });

    expect(resolveMailtrapConfig({ ...sandboxEnv, MAILTRAP_FROM_EMAIL: "" }))
      .toEqual({ ok: false, error: "MAILTRAP_FROM_EMAIL is not configured" });

    expect(
      resolveMailtrapConfig({ ...sandboxEnv, MAILTRAP_FROM_EMAIL: "not-an-email" })
    ).toEqual({
      ok: false,
      error: "MAILTRAP_FROM_EMAIL is not a valid email address: not-an-email",
    });

    expect(
      resolveMailtrapConfig({ ...sandboxEnv, MAILTRAP_SMTP_PORT: "smtp" })
    ).toEqual({
      ok: false,
      error: "MAILTRAP_SMTP_PORT is not a valid port number: smtp",
    });
  });

  test("builds the SMTP message and omits absent content", () => {
    const config = resolvedConfig(sandboxEnv);

    expect(buildSmtpMessage(config, email)).toEqual({
      from: { address: "no-reply@ivent.test", name: "Ivent" },
      to: "recipient@example.com",
      subject: "You've been invited",
      html: "<p>Hello</p>",
      text: "Hello",
    });

    expect(
      buildSmtpMessage(config, {
        to: "recipient@example.com",
        subject: "Text only",
        text: "Plain body",
      })
    ).toEqual({
      from: { address: "no-reply@ivent.test", name: "Ivent" },
      to: "recipient@example.com",
      subject: "Text only",
      text: "Plain body",
    });

    expect(() =>
      buildSmtpMessage(config, { to: "recipient@example.com", subject: "Empty" })
    ).toThrow(/requires an html or text body/i);
  });

  test("sends through the transport with the resolved config and returns the message id", async () => {
    const { transport, sent } = fakeTransport("msg-1");
    const createTransport = vi.fn(() => transport);

    const result = await sendMailtrapEmail(email, {
      env: sandboxEnv,
      createTransport,
    });

    expect(result).toEqual({ messageId: "msg-1" });
    expect(createTransport).toHaveBeenCalledWith(
      resolvedConfig(sandboxEnv),
      expect.any(Number)
    );
    expect(sent).toEqual([buildSmtpMessage(resolvedConfig(sandboxEnv), email)]);
    expect(transport.close).toHaveBeenCalledTimes(1);
  });

  test("surfaces the SMTP error text and still closes the transport", async () => {
    const transport: SmtpTransport = {
      sendMail: vi.fn(async () => {
        throw new Error("535 Authentication failed");
      }),
      close: vi.fn(),
    };

    await expect(
      sendMailtrapEmail(email, { env: sandboxEnv, createTransport: () => transport })
    ).rejects.toThrow("Mailtrap SMTP send failed: 535 Authentication failed");
    expect(transport.close).toHaveBeenCalledTimes(1);
  });

  test("fails before opening a transport when credentials are missing", async () => {
    const createTransport = vi.fn();

    await expect(
      sendMailtrapEmail(email, { env: {}, createTransport })
    ).rejects.toThrow("MAILTRAP_SMTP_USER is not configured");
    expect(createTransport).not.toHaveBeenCalled();
  });
});