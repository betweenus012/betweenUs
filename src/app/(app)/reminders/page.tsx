import { Suspense } from "react";
import { RemindersPage } from "@/components/reminders/reminders";
export default function Page() {
  return <Suspense><RemindersPage /></Suspense>;
}
