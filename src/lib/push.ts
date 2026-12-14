"use client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabaseBrowser } from "./supabase/client";

export type PushState = "unsupported" | "denied" | "off" | "on";

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function b64url(buf: ArrayBuffer | null) {
  if (!buf) return "";
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function currentPushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

async function applicationServerKey(): Promise<string> {
  const sb = supabaseBrowser();
  const { data } = await sb.rpc("get_push_public_key");
  if (data) return data;
  // First device ever: the function generates and stores the key pair.
  const res = await sb.functions.invoke("push-keys", { body: {} });
  if (res.error) {
    if (res.error instanceof FunctionsHttpError) throw new Error(((await res.error.context.json().catch(() => ({}))) as { error?: string }).error ?? "push_keys_failed");
    throw res.error;
  }
  return (res.data as { applicationServerKey: string }).applicationServerKey;
}

export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const key = await applicationServerKey();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  const { error } = await supabaseBrowser().rpc("register_push_subscription", {
    p_endpoint: sub.endpoint, p_p256dh: b64url(sub.getKey("p256dh")), p_auth: b64url(sub.getKey("auth")),
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw error;
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabaseBrowser().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
  return "off";
}
