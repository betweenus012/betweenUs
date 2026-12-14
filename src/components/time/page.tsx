"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { PageHeader, Segmented } from "@/components/ui";
import { OverlapView } from "./overlap";
import { MyAvailability } from "./availability-editor";
import { PlansList } from "./plans";

type Tab = "overlap" | "mine" | "plans";

export function TimePage() {
  const { d } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const raw = params.get("tab");
  const tab: Tab = raw === "mine" || raw === "plans" ? raw : "overlap";
  return (
    <>
      <PageHeader title={d.time.title} />
      <div className="mb-8">
        <Segmented label={d.time.title} value={tab} onChange={(t) => router.replace(t === "overlap" ? path : `${path}?tab=${t}`, { scroll: false })}
          options={[{ value: "overlap", label: d.time.overlap }, { value: "mine", label: d.time.mine }, { value: "plans", label: d.time.events }]} />
      </div>
      {tab === "overlap" ? <OverlapView /> : tab === "mine" ? <MyAvailability /> : <PlansList />}
    </>
  );
}
