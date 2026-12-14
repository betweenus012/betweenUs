import { Suspense } from "react";
import { UpdatesFeed } from "@/components/updates/feed";
export default function UpdatesPage() {
  return <Suspense><UpdatesFeed /></Suspense>;
}
