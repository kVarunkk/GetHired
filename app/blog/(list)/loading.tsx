import { Skeleton } from "@/components/ui/skeleton";
import { CardGridSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="mx-auto max-w-6xl gap-8 px-4 py-0">
      <Skeleton className="mx-auto mb-4 h-16 w-48 sm:h-20" />
      <div className="flex flex-col gap-3 md:flex-row">
        <Skeleton className="h-10 flex-1" />
        <Skeleton className="h-10 w-full md:w-80" />
      </div>
      <CardGridSkeleton count={6} lines={3} className="sm:grid-cols-2 lg:grid-cols-3" />
    </SkeletonPage>
  );
}
