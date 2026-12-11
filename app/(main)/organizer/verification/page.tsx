"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useConvexQuery } from "@/hooks/useConvexQuery";
import { OrganizerNav } from "@/components/layout/OrganizerNav";
import { VerificationRequestForm } from "@/components/organizers/VerificationRequestForm";
import { VerifiedBadge } from "@/components/organizers/VerifiedBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const STATUS_COPY: Record<string, { label: string; description: string }> = {
  unverified: {
    label: "Not verified",
    description: "Request verification to show attendees that a person reviewed your business details.",
  },
  pending: {
    label: "Pending review",
    description: "A platform reviewer is checking your request. You can withdraw it while it is pending.",
  },
  verified: {
    label: "Verified",
    description: "Your organizer profile carries the verified badge wherever it is published.",
  },
  rejected: {
    label: "Rejected",
    description: "Your last request was not approved. Read the reason and reapply when you can address it.",
  },
  revoked: {
    label: "Revoked",
    description: "Verification was removed. You can submit a new request when you are ready.",
  },
};

export default function OrganizerVerificationPage() {
  const { data, isLoading } = useConvexQuery(api.organizerVerification.getMine, {});
  const withdraw = useMutation(api.organizerVerification.withdraw);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  async function handleWithdraw() {
    setIsWithdrawing(true);
    try {
      await withdraw({});
      toast.success("Verification request withdrawn.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not withdraw the request.");
    } finally {
      setIsWithdrawing(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl space-y-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  const status = data?.profileStatus ?? "unverified";
  const request = data?.request ?? null;
  const copy = STATUS_COPY[status] ?? STATUS_COPY.unverified;
  const canApply = status === "unverified" || status === "rejected" || status === "revoked";

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Verification</h1>
          <p className="mt-1 text-muted-foreground">
            Verification is a manual review of your business details. It is free and never changes your public profile email.
          </p>
        </div>
        <OrganizerNav />
      </div>

      {!data?.profileId ? (
        <Card>
          <CardHeader>
            <CardTitle>Create your profile first</CardTitle>
            <CardDescription>Verification attaches to an organizer profile. Save one before applying.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button render={<Link href="/organizer/profile" />}>Go to your profile</Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Current status</CardTitle>
                <div className="flex items-center gap-2">
                  {status === "verified" ? <VerifiedBadge /> : null}
                  <Badge variant="outline">{copy.label}</Badge>
                </div>
              </div>
              <CardDescription>{copy.description}</CardDescription>
            </CardHeader>

            {request ? (
              <CardContent className="space-y-4 border-t pt-4">
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Legal name</dt>
                    <dd className="font-medium">{request.legalName}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Business email</dt>
                    <dd className="font-medium break-all">{request.businessEmail}</dd>
                  </div>
                  {request.businessUrl ? (
                    <div className="sm:col-span-2">
                      <dt className="text-muted-foreground">Business website</dt>
                      <dd className="font-medium break-all">{request.businessUrl}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-muted-foreground">Submitted</dt>
                    <dd className="font-medium">{format(new Date(request.submittedAt), "MMM d, yyyy")}</dd>
                  </div>
                </dl>

                {request.status === "pending" ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleWithdraw}
                      disabled={isWithdrawing}
                    >
                      {isWithdrawing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                      Withdraw request
                    </Button>
                    <p className="text-sm text-muted-foreground">You can submit a new request after withdrawing.</p>
                  </div>
                ) : null}

                {request.status === "rejected" && request.decisionReason ? (
                  <div role="status" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                    <p className="font-medium">Reviewer reason</p>
                    <p className="mt-1 whitespace-pre-wrap">{request.decisionReason}</p>
                  </div>
                ) : null}

                {request.status === "approved" ? (
                  <p className="text-sm text-muted-foreground">
                    Approved {request.reviewedAt ? format(new Date(request.reviewedAt), "MMM d, yyyy") : ""}.
                  </p>
                ) : null}
              </CardContent>
            ) : null}
          </Card>

          {canApply ? (
            <Card>
              <CardHeader>
                <CardTitle>{status === "unverified" ? "Request verification" : "Apply again"}</CardTitle>
                <CardDescription>
                  Submit the details a reviewer can check. A decision reason is shown to you if the request is rejected.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <VerificationRequestForm />
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
