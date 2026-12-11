"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useConvexQuery } from "@/hooks/useConvexQuery";
import { VerificationQueue } from "@/components/organizers/VerificationQueue";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Id } from "@/convex/_generated/dataModel";

type QueueView = "pending" | "approved";

export default function AdminVerificationsPage() {
  const [view, setView] = useState<QueueView>("pending");
  const { data: items, isLoading } = useConvexQuery(
    api.organizerVerification.listForAdmin,
    { status: view },
  );
  const approve = useMutation(api.organizerVerification.approve);
  const reject = useMutation(api.organizerVerification.reject);
  const revoke = useMutation(api.organizerVerification.revoke);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function run(id: string, action: () => Promise<unknown>, success: string) {
    setBusyId(id);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The action failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <ShieldCheck aria-hidden="true" className="size-7" />
            Organizer verification
          </h1>
          <p className="mt-1 text-muted-foreground">
            Review private business details, then approve or reject. Approval makes a published profile badge-eligible.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Verification queue filter">
        <Button
          type="button"
          variant={view === "pending" ? "default" : "outline"}
          aria-pressed={view === "pending"}
          onClick={() => setView("pending")}
        >
          Pending
        </Button>
        <Button
          type="button"
          variant={view === "approved" ? "default" : "outline"}
          aria-pressed={view === "approved"}
          onClick={() => setView("approved")}
        >
          Approved
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{view === "pending" ? "Requests awaiting review" : "Approved organizers"}</CardTitle>
          <CardDescription>
            {view === "pending"
              ? "Oldest requests are shown first. Decisions are recorded in the audit log without private values."
              : "Revoking removes the badge immediately while keeping the historical decision."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-48 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          ) : (
            <VerificationQueue
              items={items ?? []}
              busyId={busyId}
              onApprove={(requestId: Id<"organizerVerificationRequests">) =>
                run(String(requestId), () => approve({ requestId }), "Organizer approved.")
              }
              onReject={(requestId: Id<"organizerVerificationRequests">, reason: string) =>
                run(String(requestId), () => reject({ requestId, reason }), "Request rejected.")
              }
              onRevoke={(profileId: Id<"organizerProfiles">, reason: string) =>
                run(String(profileId), () => revoke({ profileId, reason }), "Verification revoked.")
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
