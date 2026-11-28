import { Skeleton } from "@/components/ui/skeleton";
import { AskBoxSkeleton, CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="mb-0 px-4 pb-16 pt-4">
      <HeaderSkeleton actions={1} />
      <AskBoxSkeleton />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-10 w-32" />
      </div>
      <Skeleton className="h-10 w-full max-w-sm" />
      <div className="flex gap-3 overflow-hidden">
        <CardSkeleton lines={6} className="w-64 shrink-0" />
        <CardSkeleton lines={4} className="w-64 shrink-0" />
        <CardSkeleton lines={5} className="w-64 shrink-0" />
        <CardSkeleton lines={3} className="w-64 shrink-0" />
      </div>
    </SkeletonPage>
  );
}
