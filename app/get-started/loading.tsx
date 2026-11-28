import { Skeleton } from "@/components/ui/skeleton";
import { FormSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton />
      <Skeleton className="h-20 w-full max-w-2xl rounded-xl" />
      <Skeleton className="h-2 w-full max-w-2xl rounded-full" />
      <FormSkeleton fields={5} className="max-w-2xl" />
    </SkeletonPage>
  );
}
