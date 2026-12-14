import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="space-y-8 pt-4" aria-busy="true">
      <div className="skeleton h-10 w-2/3" />
      <Skeleton lines={3} />
      <Skeleton lines={2} />
    </div>
  );
}
