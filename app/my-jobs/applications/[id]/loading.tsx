import { Skeleton } from "@/components/ui/skeleton";
import { CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="mb-0">
      <HeaderSkeleton back />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="grid h-fit gap-4 sm:grid-cols-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-32 sm:col-span-2" />
          <Skeleton className="h-10 w-32" />
        </div>
        <CardSkeleton lines={4} className="h-fit" />
      </div>
    </SkeletonPage>
  );
}
