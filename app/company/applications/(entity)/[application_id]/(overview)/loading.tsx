import { AskBoxSkeleton, CardSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="p-0">
      <AskBoxSkeleton />
      <CardSkeleton lines={8} />
    </SkeletonPage>
  );
}
