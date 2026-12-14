"use client";
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "./supabase/client";

export type Bucket = "images" | "voice";
export const LIMITS: Record<Bucket, { bytes: number; types: string[] }> = {
  images: { bytes: 10 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"] },
  voice: { bytes: 15 * 1024 * 1024, types: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/wav", "audio/x-m4a"] },
};

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif",
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/aac": "aac", "audio/wav": "wav", "audio/x-m4a": "m4a",
};

export class MediaError extends Error {
  constructor(public reason: "too_large" | "unsupported") { super(reason); }
}

export function baseMime(type: string) {
  return type.split(";")[0].trim().toLowerCase();
}

export function validateMedia(bucket: Bucket, file: Blob) {
  const type = baseMime(file.type);
  if (!LIMITS[bucket].types.includes(type)) throw new MediaError("unsupported");
  if (file.size > LIMITS[bucket].bytes) throw new MediaError("too_large");
}

/** Uploads to <space>/<user>/<area>/<uuid>.<ext>, the only layout storage policies accept. */
export async function uploadMedia(bucket: Bucket, spaceId: string, userId: string, area: string, file: Blob): Promise<string> {
  validateMedia(bucket, file);
  const type = baseMime(file.type);
  const path = `${spaceId}/${userId}/${area}/${crypto.randomUUID()}.${EXT[type]}`;
  const { error } = await supabaseBrowser().storage.from(bucket).upload(path, file, { contentType: type, upsert: false });
  if (error) throw error;
  return path;
}

export async function removeMedia(bucket: Bucket, path: string | null | undefined) {
  if (!path) return;
  await supabaseBrowser().storage.from(bucket).remove([path]);
}

/** Short-lived signed URL for private media (buckets are never public). */
export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  return useQuery({
    queryKey: ["signed", bucket, path],
    enabled: !!path,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().storage.from(bucket).createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

/** Downscales large photos client-side before upload (keeps EXIF-free JPEG). */
export async function prepareImage(file: File, maxDim = 2048): Promise<Blob> {
  const type = baseMime(file.type);
  if (!["image/jpeg", "image/png", "image/webp"].includes(type) || typeof createImageBitmap === "undefined") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 2_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86));
    return blob ?? file;
  } catch {
    return file;
  }
}
