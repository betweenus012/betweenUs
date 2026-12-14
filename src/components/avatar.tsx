"use client";
import type { Profile } from "@/components/app/context";
import { useSignedUrl } from "@/lib/media";
import { useProfiles } from "@/lib/queries";
import { Avatar } from "@/components/ui";

/** Avatar with the profile photo from private storage (signed URL), falling back to initials. */
export function ProfileAvatar({ profile, size = 36 }: { profile: Pick<Profile, "display_name" | "avatar_path"> | null | undefined; size?: number }) {
  const { data: url } = useSignedUrl("images", profile?.avatar_path);
  return <Avatar name={profile?.display_name ?? "?"} url={url} size={size} />;
}

/** Avatar for a member id, using the cached space profiles. */
export function MemberAvatar({ id, size = 36 }: { id: string | null | undefined; size?: number }) {
  const profiles = useProfiles().data;
  return <ProfileAvatar profile={profiles?.find((p) => p.id === id)} size={size} />;
}
