import { Skeleton } from "@/components/ui/skeleton";
import { FormSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="mb-0">
      <HeaderSkeleton back />
      <div className="flex max-w-2xl flex-col gap-6">
        <Skeleton className="h-28 w-full rounded-xl" />
        <FormSkeleton fields={5} className="max-w-2xl" />
      </div>
    </SkeletonPage>
  );
}
