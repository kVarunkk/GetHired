import { Skeleton } from "@/components/ui/skeleton";
import { CardSkeleton, DocumentSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="mx-auto max-w-6xl px-4 py-0">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-12">
        <div className="flex min-w-0 flex-col items-center gap-6 pt-2">
          <Skeleton className="h-4 w-4 self-start" />
          <Skeleton className="h-64 w-full rounded-lg sm:h-96" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-4 w-40" />
          <DocumentSkeleton sections={4} className="border-0 p-0" />
        </div>
        <CardSkeleton lines={4} className="mt-6 h-fit lg:mt-14" />
      </div>
    </SkeletonPage>
  );
}
