"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { createHash, randomBytes } from "crypto";
import { sendEmail } from "./emailService";
import type { Id } from "./_generated/dataModel";

const ROLE_LABELS = {
  co_organizer: "Co-organizer",
  check_in: "Check-in staff",
} as const;

function siteUrl(): string {
  const configured =
    process.env.SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";
  return configured.replace(/\/+$/, "");
}

function createToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface InviteWriteResult {
  inviteId: Id<"eventInvites">;
  eventTitle: string;
  eventSlug: string;
  inviterName: string;
  email: string;
  role: keyof typeof ROLE_LABELS;
}

interface InvitePreviewResult {
  eventTitle: string;
  eventSlug: string;
  eventDate: number;
  role: keyof typeof ROLE_LABELS;
  emailMasked: string;
  status: "pending" | "accepted" | "revoked" | "declined";
  expiresAt: number;
  expired: boolean;
}

interface AcceptInviteResult {
  eventId: Id<"events">;
  eventSlug: string;
  eventTitle: string;
  role: keyof typeof ROLE_LABELS;
  alreadyMember: boolean;
}

interface InviteEmailInput {
  to: string;
  eventTitle: string;
  inviterName: string;
  role: keyof typeof ROLE_LABELS;
  url: string;
}

async function deliverInviteEmail(
  ctx: Parameters<typeof sendEmail>[0],
  input: InviteEmailInput
): Promise<boolean> {
  const roleLabel = ROLE_LABELS[input.role];
  const safeEvent = escapeHtml(input.eventTitle);
  const safeInviter = escapeHtml(input.inviterName);
  const safeUrl = escapeHtml(input.url);

  const safeSubject = input.eventTitle.replace(/[\r\n]+/g, " ");
  const subject = `You're invited to help run ${safeSubject}`;
  const text = [
    `${input.inviterName} invited you to join "${input.eventTitle}" as ${roleLabel}.`,
    "",
    `Accept the invitation: ${input.url}`,
    "",
    "This single-use link expires in 7 days and only works for this email address.",
    "If you were not expecting this invitation, you can ignore this email.",
  ].join("\n");

  const html = [
    `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;color:#18181b;max-width:560px;margin:0 auto">`,
    `<h1 style="font-size:22px;margin:0 0 16px">Help run ${safeEvent}</h1>`,
    `<p>${safeInviter} invited you to join <strong>${safeEvent}</strong> as <strong>${roleLabel}</strong>.</p>`,
    `<p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;background:#f97316;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Accept invitation</a></p>`,
    `<p style="color:#52525b;font-size:14px">This single-use link expires in 7 days and only works for this email address. If you were not expecting it, you can ignore this email.</p>`,
    `</div>`,
  ].join("");

  try {
    await sendEmail(ctx, {
      to: input.to,
      subject,
      html,
      text,
      template: "team_invite",
    });
    return true;
  } catch (error) {
    // The invitation is already persisted. Never fail the mutation because the
    // provider is down; the owner still gets a copy link.
    console.error(
      "Team invitation email failed:",
      error instanceof Error ? error.message : "Unknown email error"
    );
    return false;
  }
}

export const createInvite = action({
  args: {
    eventId: v.id("events"),
    email: v.string(),
    role: v.union(v.literal("co_organizer"), v.literal("check_in")),
  },
  handler: async (
    ctx,
    args
  ): Promise<{ inviteId: Id<"eventInvites">; url: string; emailSent: boolean }> => {
    const token = createToken();
    const result: InviteWriteResult = await ctx.runMutation(
      internal.eventTeam.createInviteInternal,
      {
      eventId: args.eventId,
      email: args.email,
      role: args.role,
      tokenHash: hashToken(token),
    });

    const url = `${siteUrl()}/invite/${token}`;
    const emailSent = await deliverInviteEmail(ctx, {
      to: result.email,
      eventTitle: result.eventTitle,
      inviterName: result.inviterName,
      role: args.role,
      url,
    });

    return { inviteId: result.inviteId, url, emailSent };
  },
});

export const resendInvite = action({
  args: { inviteId: v.id("eventInvites") },
  handler: async (
    ctx,
    args
  ): Promise<{ inviteId: Id<"eventInvites">; url: string; emailSent: boolean }> => {
    const token = createToken();
    const result: InviteWriteResult = await ctx.runMutation(
      internal.eventTeam.resendInviteInternal,
      {
      inviteId: args.inviteId,
      tokenHash: hashToken(token),
    });

    const url = `${siteUrl()}/invite/${token}`;
    const emailSent = await deliverInviteEmail(ctx, {
      to: result.email,
      eventTitle: result.eventTitle,
      inviterName: result.inviterName,
      role: result.role,
      url,
    });

    return { inviteId: result.inviteId, url, emailSent };
  },
});

export const previewInvite = action({
  args: { token: v.string() },
  handler: async (ctx, args): Promise<InvitePreviewResult | null> => {
    if (args.token.length < 32 || args.token.length > 128) return null;
    return await ctx.runQuery(internal.eventTeam.previewInviteInternal, {
      tokenHash: hashToken(args.token),
    });
  },
});

export const acceptInvite = action({
  args: { token: v.string() },
  handler: async (ctx, args): Promise<AcceptInviteResult> => {
    if (args.token.length < 32 || args.token.length > 128) {
      throw new Error("This invitation is invalid or has expired.");
    }
    return await ctx.runMutation(internal.eventTeam.acceptInviteInternal, {
      tokenHash: hashToken(args.token),
    });
  },
});

export const declineInvite = action({
  args: { token: v.string() },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    if (args.token.length < 32 || args.token.length > 128) {
      throw new Error("This invitation is invalid or has expired.");
    }
    return await ctx.runMutation(internal.eventTeam.declineInviteInternal, {
      tokenHash: hashToken(args.token),
    });
  },
});
