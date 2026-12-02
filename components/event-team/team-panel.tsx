"use client";

import { useState } from "react";
import { format } from "date-fns";
import { useAction, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import {
  Clock,
  Copy,
  History,
  Loader2,
  RotateCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConvexQuery } from "@/hooks/useConvexQuery";
import {
  ASSIGNABLE_EVENT_ROLES,
  EVENT_ROLE_LABELS,
  eventRoleLabel,
  type AssignableEventRole,
} from "@/lib/event-team";
import { InviteDialog } from "./invite-dialog";

interface TeamPanelProps {
  eventId: Id<"events">;
  eventTitle: string;
  canManage: boolean;
}

const ACTIVITY_LABELS: Record<string, string> = {
  "event_team.invite_created": "invited",
  "event_team.invite_resent": "resent an invitation to",
  "event_team.invite_revoked": "revoked the invitation for",
  "event_team.invite_accepted": "joined as team member",
  "event_team.invite_declined": "declined the invitation for",
  "event_team.member_role_changed": "changed the role of",
  "event_team.member_removed": "removed",
};

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export function TeamPanel({ eventId, eventTitle, canManage }: TeamPanelProps) {
  const { data: team, isLoading } = useConvexQuery(api.eventTeam.getTeam, {
    eventId,
  });
  const { data: activity } = useConvexQuery(api.eventTeam.getActivity, {
    eventId,
  });

  const updateMemberRole = useMutation(api.eventTeam.updateMemberRole);
  const removeMember = useMutation(api.eventTeam.removeMember);
  const revokeInvite = useMutation(api.eventTeam.revokeInvite);
  const resendInvite = useAction(api.eventTeamNode.resendInvite);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const handleRoleChange = async (
    memberId: Id<"eventMembers">,
    role: AssignableEventRole
  ) => {
    setBusyId(memberId);
    try {
      await updateMemberRole({ memberId, role });
      toast.success("Role updated");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update the role."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (
    memberId: Id<"eventMembers">,
    name: string
  ) => {
    if (
      !window.confirm(
        `Remove ${name} from this event's team? They will lose access immediately.`
      )
    ) {
      return;
    }

    setBusyId(memberId);
    try {
      await removeMember({ memberId });
      toast.success("Team member removed");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not remove the member."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (
    inviteId: Id<"eventInvites">,
    email: string
  ) => {
    if (!window.confirm(`Revoke the pending invitation for ${email}?`)) return;

    setBusyId(inviteId);
    try {
      await revokeInvite({ inviteId });
      toast.success("Invitation revoked");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not revoke the invitation."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleResend = async (inviteId: Id<"eventInvites">) => {
    setBusyId(inviteId);
    try {
      const result = await resendInvite({ inviteId });
      if (result.emailSent) {
        toast.success("Invitation resent. The previous link no longer works.");
        setManualLink(null);
      } else {
        setManualLink(result.url);
        toast.warning("Email failed. Copy the new link and share it manually.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not resend the invitation."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyManual = async () => {
    if (!manualLink) return;
    const ok = await copyText(manualLink);
    toast[ok ? "success" : "error"](
      ok ? "New invite link copied" : "Could not copy the link"
    );
  };

  if (isLoading || !team) {
    return (
      <Card className="border-border/50 bg-card/50">
        <CardContent className="flex items-center justify-center py-16">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <span className="sr-only">Loading team</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border/50 bg-card/50">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <Users className="size-5 text-muted-foreground" />
            Event team
          </CardTitle>
          <CardDescription>
            {canManage
              ? "Delegate check-in or co-organizer access. The owner always keeps full control."
              : "People helping run this event. Only the owner can change the team."}
          </CardDescription>
        </div>
        {canManage && (
          <Button
            size="sm"
            className="gap-2 self-start"
            onClick={() => setInviteOpen(true)}
          >
            <UserPlus className="size-4" />
            Invite teammate
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-8">
        {manualLink && (
          <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium">Email delivery failed</p>
              <p className="truncate font-mono text-xs text-muted-foreground">
                {manualLink}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="gap-2 self-start"
              onClick={() => void handleCopyManual()}
            >
              <Copy className="size-4" />
              Copy link
            </Button>
          </div>
        )}

        <section className="space-y-3" aria-labelledby="team-members-heading">
          <div className="flex items-center justify-between gap-3">
            <h3 id="team-members-heading" className="text-sm font-semibold">
              Members
            </h3>
            <span className="text-xs text-muted-foreground">
              {team.members.length + 1} of 21 seats
            </span>
          </div>

          <div className="divide-y divide-border/50 rounded-lg border border-border/50">
            <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{team.owner.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {team.owner.email || "Event owner"}
                </p>
              </div>
              <Badge variant="secondary" className="gap-1 self-start sm:self-auto">
                <ShieldCheck className="size-3" />
                Owner
              </Badge>
            </div>

            {team.members.length === 0 && (
              <p className="p-4 text-sm text-muted-foreground">
                No teammates yet. Invite someone to help with check-in or event management.
              </p>
            )}

            {team.members.map((member) => (
              <div
                key={member._id}
                className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{member.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {member.email || "No email on file"}
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  {canManage ? (
                    <Select
                      value={member.role}
                      onValueChange={(value) => {
                        if (value) {
                          void handleRoleChange(
                            member._id,
                            value as AssignableEventRole
                          );
                        }
                      }}
                      disabled={busyId === member._id}
                    >
                      <SelectTrigger
                        className="w-[150px]"
                        aria-label={`Role for ${member.name}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ASSIGNABLE_EVENT_ROLES.map((role) => (
                          <SelectItem key={role} value={role}>
                            {EVENT_ROLE_LABELS[role]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="outline">
                      {eventRoleLabel(member.role)}
                    </Badge>
                  )}
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleRemove(member._id, member.name)}
                      disabled={busyId === member._id}
                      aria-label={`Remove ${member.name} from the team`}
                    >
                      {busyId === member._id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3" aria-labelledby="team-invites-heading">
          <h3 id="team-invites-heading" className="text-sm font-semibold">
            Pending invitations
          </h3>

          {team.invites.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
              No pending invitations.
            </p>
          ) : (
            <div className="divide-y divide-border/50 rounded-lg border border-border/50">
              {team.invites.map((invite) => {
                const expired = invite.expiresAt < now;
                return (
                  <div
                    key={invite._id}
                    className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">{invite.email}</p>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{eventRoleLabel(invite.role)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {expired ? "Expired" : `Expires ${format(invite.expiresAt, "MMM d")}`}
                        </span>
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => void handleResend(invite._id)}
                          disabled={busyId === invite._id}
                        >
                          {busyId === invite._id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <RotateCw className="size-4" />
                          )}
                          Resend
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleRevoke(invite._id, invite.email)}
                          disabled={busyId === invite._id}
                          aria-label={`Revoke invitation for ${invite.email}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3" aria-labelledby="team-activity-heading">
          <h3
            id="team-activity-heading"
            className="flex items-center gap-2 text-sm font-semibold"
          >
            <History className="size-4 text-muted-foreground" />
            Recent team activity
          </h3>
          {!activity || activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Team changes will appear here.
            </p>
          ) : (
            <ul className="space-y-2">
              {activity.map((entry) => (
                <li
                  key={entry._id}
                  className="flex flex-col gap-1 text-sm sm:flex-row sm:items-baseline sm:justify-between"
                >
                  <span className="text-muted-foreground">
                    <span className="font-medium text-foreground">{entry.actorName}</span>{" "}
                    {ACTIVITY_LABELS[entry.action] ?? "updated the team"}
                    {entry.email ? ` ${entry.email}` : ""}
                    {entry.role ? ` (${eventRoleLabel(entry.role as AssignableEventRole)})` : ""}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {format(entry.createdAt, "MMM d, p")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>

      <InviteDialog
        eventId={eventId}
        eventTitle={eventTitle}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />
    </Card>
  );
}
