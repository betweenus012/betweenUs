"use client";
// Uploads to private storage with progress, retrying through brief network drops and
// waiting for the connection to come back when offline. Paths follow <space>/<user>/<area>/…,
// the only layout the storage policies accept.
import { supabaseBrowser } from "@/lib/supabase/client";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";
import { baseMime, validateMedia, type Bucket } from "@/lib/media";

const EXT: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/aac": "aac", "audio/wav": "wav", "audio/x-m4a": "m4a",
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif",
};

export class UploadError extends Error {
  constructor(public kind: "offline" | "network" | "rejected" | "auth", message: string = kind) { super(message); }
}

function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function putOnce(url: string, file: Blob, type: string, token: string, onProgress?: (p: number) => void, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("content-type", type);
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      // A retry after a lost response finds the object already stored.
      if (xhr.status === 409 || /already exists|Duplicate/i.test(xhr.responseText)) return resolve();
      reject(new UploadError(xhr.status === 401 || xhr.status === 403 ? "auth" : xhr.status >= 500 ? "network" : "rejected", `status_${xhr.status}`));
    };
    xhr.onerror = () => reject(new UploadError(navigator.onLine ? "network" : "offline"));
    xhr.ontimeout = () => reject(new UploadError("network"));
    xhr.timeout = 120_000;
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.onabort = () => reject(new DOMException("aborted", "AbortError"));
    xhr.send(file);
  });
}

function waitOnline(signal?: AbortSignal) {
  if (navigator.onLine) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const done = () => { window.removeEventListener("online", done); resolve(); };
    window.addEventListener("online", done);
    signal?.addEventListener("abort", () => { window.removeEventListener("online", done); reject(new DOMException("aborted", "AbortError")); });
  });
}

export interface UploadOptions {
  onProgress?: (fraction: number) => void;
  onWaiting?: (waiting: boolean) => void;
  signal?: AbortSignal;
  attempts?: number;
  /** Reuse a path from a previous attempt so a retry never creates a second file. */
  path?: string;
}

export function mediaPath(spaceId: string, userId: string, area: string, file: Blob) {
  return `${spaceId}/${userId}/${area}/${crypto.randomUUID()}.${EXT[baseMime(file.type)] ?? "bin"}`;
}

export async function uploadWithProgress(bucket: Bucket, spaceId: string, userId: string, area: string, file: Blob, opts: UploadOptions = {}): Promise<string> {
  validateMedia(bucket, file);
  const type = baseMime(file.type);
  const path = opts.path ?? mediaPath(spaceId, userId, area, file);
  const url = `${SUPABASE_URL}/storage/v1/object/${bucket}/${encodePath(path)}`;
  const attempts = opts.attempts ?? 4;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    if (!navigator.onLine) {
      opts.onWaiting?.(true);
      await waitOnline(opts.signal);
      opts.onWaiting?.(false);
    }
    const { data } = await supabaseBrowser().auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new UploadError("auth");
    try {
      opts.onProgress?.(0);
      await putOnce(url, file, type, token, opts.onProgress, opts.signal);
      opts.onProgress?.(1);
      return path;
    } catch (err) {
      lastErr = err;
      if (err instanceof UploadError && (err.kind === "rejected" || err.kind === "auth")) throw err;
      if ((err as DOMException)?.name === "AbortError") throw err;
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }
  throw lastErr;
}

export interface SavedClip { id: string; storage_path: string; duration_ms: number; peaks: number[] | null }

/** Uploads a recording and registers it as a voice clip (type and size are checked by the server). */
export async function saveVoiceClip(spaceId: string, userId: string, area: string, voice: { blob: Blob; durationMs: number; peaks: number[] }, opts: UploadOptions = {}): Promise<SavedClip> {
  const path = await uploadWithProgress("voice", spaceId, userId, area, voice.blob, opts);
  const { data, error } = await supabaseBrowser().from("voice_clips")
    .insert({ space_id: spaceId, owner_id: userId, storage_path: path, duration_ms: Math.max(300, Math.min(900_000, Math.round(voice.durationMs))), peaks: voice.peaks.length ? voice.peaks : null })
    .select("id, storage_path, duration_ms, peaks").single();
  if (error) {
    if (error.code === "23505") {
      const { data: existing } = await supabaseBrowser().from("voice_clips").select("id, storage_path, duration_ms, peaks").eq("storage_path", path).single();
      if (existing) return existing as SavedClip;
    }
    throw error;
  }
  return data as SavedClip;
}
