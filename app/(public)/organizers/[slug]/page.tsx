"use client";

import { notFound, useParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { useConvexQuery } from "@/hooks/useConvexQuery";
import { OrganizerProfileView } from "@/components/organizers/OrganizerProfileView";
import { Skeleton } from "@/components/ui/skeleton";

function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading organizer profile" role="status">
      <Skeleton className="h-52 w-full rounded-xl" />
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
    </div>
  );
}

export default function OrganizerProfilePage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const { data: profile, isLoading } = useConvexQuery(
    api.organizerProfiles.getPublicBySlug,
    { slug },
  );

  if (isLoading) return <ProfileSkeleton />;
  if (!profile) notFound();

  return <OrganizerProfileView profile={profile} />;
}
