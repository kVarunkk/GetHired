import { Skeleton } from "@/components/ui/skeleton";
import { CardSkeleton, FormSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton back eyebrow />
      <div className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Skeleton className="h-28 w-full rounded-xl" />
          <FormSkeleton fields={5} />
        </div>
        <CardSkeleton lines={8} className="h-fit" />
      </div>
    </SkeletonPage>
  );
}
