"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { ExternalLink, Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useConvexQuery } from "@/hooks/useConvexQuery";
import { OrganizerNav } from "@/components/layout/OrganizerNav";
import { OrganizerProfileForm } from "@/components/organizers/OrganizerProfileForm";
import { VerifiedBadge } from "@/components/organizers/VerifiedBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const STATUS_LABELS: Record<string, string> = {
  unverified: "Not verified",
  pending: "Verification pending",
  verified: "Verified organizer",
  rejected: "Verification rejected",
  revoked: "Verification revoked",
};

export default function OrganizerProfilePage() {
  const { data: profile, isLoading } = useConvexQuery(api.organizerProfiles.getMine, {});
  const setPublished = useMutation(api.organizerProfiles.setPublished);
  const [isToggling, setIsToggling] = useState(false);

  async function togglePublished() {
    if (!profile) return;
    setIsToggling(true);
    try {
      await setPublished({ isPublished: !profile.isPublished });
      toast.success(profile.isPublished ? "Profile unpublished." : "Profile published.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change visibility.");
    } finally {
      setIsToggling(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl space-y-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const status = profile?.verificationStatus ?? "unverified";
  const initial = profile
    ? {
        displayName: profile.displayName,
        slug: profile.slug,
        bio: profile.bio,
        logoUrl: profile.logoUrl,
        websiteUrl: profile.websiteUrl,
        location: profile.location,
        contactEmail: profile.contactEmail,
      }
    : undefined;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Organizer profile</h1>
          <p className="mt-1 text-muted-foreground">
            Give attendees a stable place to learn about you and find your events.
          </p>
        </div>
        <OrganizerNav />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Public visibility</CardTitle>
              <CardDescription>
                Publishing requires at least one event you own. You can unpublish at any time.
              </CardDescription>
            </div>
            <Badge variant={profile?.isPublished ? "default" : "outline"}>
              {profile?.isPublished ? "Published" : "Draft"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={togglePublished}
            disabled={!profile || isToggling}
            variant={profile?.isPublished ? "outline" : "default"}
          >
            {isToggling ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {profile?.isPublished ? "Unpublish profile" : "Publish profile"}
          </Button>
          {profile?.isPublished ? (
            <Link
              href={`/organizers/${profile.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
            >
              View public profile
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Link>
          ) : null}
          {!profile ? (
            <p className="text-sm text-muted-foreground">Save your profile first, then publish it.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Profile details</CardTitle>
            <div className="flex items-center gap-2">
              {status === "verified" ? <VerifiedBadge /> : null}
              <Badge variant="outline">{STATUS_LABELS[status] ?? status}</Badge>
            </div>
          </div>
          <CardDescription>
            This information appears on your public profile. Your account email is never shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrganizerProfileForm
            key={`${profile?._id ?? "new"}-${profile?.updatedAt ?? 0}`}
            initial={initial}
            slugLocked={Boolean(profile?.publishedAt)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
