"use client";

import { useState } from "react";
import { format } from "date-fns";
import { ExternalLink, Loader2 } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type VerificationQueueItem = {
  requestId: Id<"organizerVerificationRequests">;
  legalName: string;
  businessEmail: string;
  businessUrl?: string;
  evidenceNote: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  submittedAt: number;
  reviewedAt?: number;
  decisionReason?: string;
  profile: {
    profileId: Id<"organizerProfiles">;
    displayName: string;
    slug: string;
    isPublished: boolean;
    verificationStatus: string;
  };
};

type Props = {
  items: VerificationQueueItem[];
  busyId: string | null;
  onApprove: (requestId: Id<"organizerVerificationRequests">) => Promise<void>;
  onReject: (requestId: Id<"organizerVerificationRequests">, reason: string) => Promise<void>;
  onRevoke: (profileId: Id<"organizerProfiles">, reason: string) => Promise<void>;
};

export function VerificationQueue({ items, busyId, onApprove, onReject, onRevoke }: Props) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const reasonFor = (id: string) => reasons[id] ?? "";
  const setReason = (id: string, value: string) => {
    setReasons((current) => ({ ...current, [id]: value }));
    setErrors((current) => ({ ...current, [id]: "" }));
  };

  const requireReason = (id: string): string | null => {
    const value = reasonFor(id).trim();
    if (value.length < 3 || value.length > 500) {
      setErrors((current) => ({ ...current, [id]: "Use 3-500 characters." }));
      return null;
    }
    return value;
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        No requests in this view.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => {
        const id = String(item.requestId);
        const busy = busyId === id || busyId === String(item.profile.profileId);
        const pending = item.status === "pending";
        const verified = item.profile.verificationStatus === "verified";
        const errorId = `reason-error-${id}`;

        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-lg">{item.profile.displayName}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    /organizers/{item.profile.slug} · submitted {format(new Date(item.submittedAt), "MMM d, yyyy · h:mm a")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{item.status}</Badge>
                  <Badge variant={item.profile.isPublished ? "default" : "secondary"}>
                    {item.profile.isPublished ? "Published" : "Unpublished"}
                  </Badge>
                  {verified ? <Badge variant="secondary">Verified</Badge> : null}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Legal name</dt>
                  <dd className="font-medium">{item.legalName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Business email</dt>
                  <dd className="font-medium break-all">{item.businessEmail}</dd>
                </div>
                {item.businessUrl ? (
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">Business website</dt>
                    <dd>
                      <a
                        href={item.businessUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 font-medium break-all underline-offset-4 hover:underline"
                      >
                        {item.businessUrl}
                        <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                      </a>
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div>
                <p className="text-sm text-muted-foreground">Evidence note</p>
                <p className="mt-1 whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 text-sm">
                  {item.evidenceNote}
                </p>
              </div>

              {item.decisionReason ? (
                <div>
                  <p className="text-sm text-muted-foreground">Decision reason</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{item.decisionReason}</p>
                </div>
              ) : null}

              {pending ? (
                <div className="space-y-3 border-t pt-4">
                  <div className="space-y-2">
                    <Label htmlFor={`reject-reason-${id}`}>Reason if rejecting</Label>
                    <Textarea
                      id={`reject-reason-${id}`}
                      value={reasonFor(id)}
                      onChange={(event) => setReason(id, event.target.value)}
                      rows={2}
                      maxLength={500}
                      aria-invalid={Boolean(errors[id])}
                      aria-describedby={errors[id] ? errorId : undefined}
                    />
                    {errors[id] ? (
                      <p id={errorId} role="alert" className="text-sm text-destructive">
                        {errors[id]}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => void onApprove(item.requestId)}
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => {
                        const reason = requireReason(id);
                        if (reason) void onReject(item.requestId, reason);
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ) : null}

              {!pending && verified ? (
                <div className="space-y-3 border-t pt-4">
                  <div className="space-y-2">
                    <Label htmlFor={`revoke-reason-${id}`}>Reason for revoking verification</Label>
                    <Textarea
                      id={`revoke-reason-${id}`}
                      value={reasonFor(id)}
                      onChange={(event) => setReason(id, event.target.value)}
                      rows={2}
                      maxLength={500}
                      aria-invalid={Boolean(errors[id])}
                      aria-describedby={errors[id] ? errorId : undefined}
                    />
                    {errors[id] ? (
                      <p id={errorId} role="alert" className="text-sm text-destructive">
                        {errors[id]}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => {
                      const reason = requireReason(id);
                      if (reason) void onRevoke(item.profile.profileId, reason);
                    }}
                  >
                    Revoke verification
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
