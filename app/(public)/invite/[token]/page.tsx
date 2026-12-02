"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  CalendarDays,
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
  XCircle,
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
import { EVENT_ROLE_DESCRIPTIONS, eventRoleLabel } from "@/lib/event-team";

type Preview = {
  eventTitle: string;
  eventSlug: string;
  eventDate: number;
  role: "co_organizer" | "check_in";
  emailMasked: string;
  status: "pending" | "accepted" | "revoked" | "declined";
  expiresAt: number;
  expired: boolean;
};

export default function InvitePage() {
  const params = useParams<{ token: string | string[] }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const previewInvite = useAction(api.eventTeamNode.previewInvite);
  const acceptInvite = useAction(api.eventTeamNode.acceptInvite);
  const declineInvite = useAction(api.eventTeamNode.declineInvite);

  const [preview, setPreview] = useState<Preview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : "This invitation link is missing its token."
  );

  useEffect(() => {
    let cancelled = false;
    if (!token) return;

    previewInvite({ token })
      .then((result) => {
        if (!cancelled) setPreview(result as Preview | null);
      })
      .catch(() => {
        if (!cancelled) setError("This invitation could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, previewInvite]);

  const handleAccept = async () => {
    if (!token) return;
    setIsAccepting(true);
    setError(null);
    try {
      const result = await acceptInvite({ token });
      toast.success(
        result.alreadyMember
          ? "You are already on this event's team."
          : `You joined as ${eventRoleLabel(result.role)}.`
      );
      router.push(`/my-events/${result.eventId}`);
    } catch (acceptError) {
      setError(
        acceptError instanceof Error
          ? acceptError.message
          : "This invitation could not be accepted."
      );
    } finally {
      setIsAccepting(false);
    }
  };

  const handleDecline = async () => {
    if (!token) return;
    setIsDeclining(true);
    setError(null);
    try {
      await declineInvite({ token });
      setPreview((current) => (current ? { ...current, status: "declined" } : current));
      toast.success("Invitation declined");
    } catch (declineError) {
      setError(
        declineError instanceof Error
          ? declineError.message
          : "This invitation could not be declined."
      );
    } finally {
      setIsDeclining(false);
    }
  };

  const signInHref = `/signin?redirect_url=${encodeURIComponent(`/invite/${token ?? ""}`)}`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-16">
      <Card className="w-full max-w-lg border-border/60 bg-card/60">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="size-6" />
          </div>
          <CardTitle className="text-xl">Event team invitation</CardTitle>
          <CardDescription>
            A private invitation to help run an event on Ivent.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {(isLoading || !isLoaded) && Boolean(token) && (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
              <span className="sr-only">Loading invitation</span>
            </div>
          )}

          {!isLoading && isLoaded && !preview && Boolean(token) && (
            <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-center">
              <XCircle className="mx-auto size-6 text-destructive" />
              <p className="font-medium">This invitation is invalid or has expired</p>
              <p className="text-sm text-muted-foreground">
                Ask the event owner to send you a fresh invitation.
              </p>
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-4 text-center">
                <p className="text-lg font-semibold">{preview.eventTitle}</p>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                  <CalendarDays className="size-4" />
                  {format(preview.eventDate, "PPPp")}
                </p>
                <Badge variant="secondary" className="mt-3">
                  {eventRoleLabel(preview.role)}
                </Badge>
                <p className="mt-2 text-xs text-muted-foreground">
                  {EVENT_ROLE_DESCRIPTIONS[preview.role]}
                </p>
              </div>

              <p className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                <Mail className="size-4" />
                Sent to {preview.emailMasked}
              </p>

              {preview.status === "pending" && !preview.expired && (
                <>
                  {!isSignedIn ? (
                    <div className="space-y-3">
                      <p className="text-center text-sm text-muted-foreground">
                        Sign in with the email address this invitation was sent to.
                      </p>
                      <Button
                        className="w-full"
                        render={<Link href={signInHref} />}
                      >
                        Sign in to accept
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        className="flex-1 gap-2"
                        onClick={() => void handleAccept()}
                        disabled={isAccepting || isDeclining}
                      >
                        {isAccepting ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="size-4" />
                        )}
                        Accept invitation
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => void handleDecline()}
                        disabled={isAccepting || isDeclining}
                      >
                        {isDeclining ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          "Decline"
                        )}
                      </Button>
                    </div>
                  )}
                </>
              )}

              {preview.status === "accepted" && (
                <div className="space-y-3 text-center">
                  <p className="flex items-center justify-center gap-2 text-sm font-medium">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    This invitation has already been accepted.
                  </p>
                  <Button
                    variant="outline"
                    className="w-full"
                    render={<Link href="/my-events" />}
                  >
                    Go to My Events
                  </Button>
                </div>
              )}

              {(preview.status === "revoked" ||
                preview.status === "declined" ||
                preview.expired) && (
                <p className="rounded-lg border border-border/60 p-4 text-center text-sm text-muted-foreground">
                  This invitation is no longer active. Ask the event owner for a new one.
                </p>
              )}

              {error && (
                <p role="alert" className="text-center text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}

          {!isLoading && !preview && error && (
            <p role="alert" className="text-center text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
