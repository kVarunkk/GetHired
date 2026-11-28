import { Skeleton } from "@/components/ui/skeleton";
import { AskBoxSkeleton, CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="max-w-3xl">
      <HeaderSkeleton back eyebrow actions={1} />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-9 w-32" />
      </div>
      <AskBoxSkeleton />
      <CardSkeleton lines={4} />
      <CardSkeleton lines={2} />
    </SkeletonPage>
  );
}
