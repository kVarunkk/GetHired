import { AskBoxSkeleton, CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton />
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <AskBoxSkeleton />
        <CardSkeleton lines={4} />
        <CardSkeleton lines={3} />
        <CardSkeleton lines={3} />
        <CardSkeleton lines={1} />
        <CardSkeleton lines={1} />
      </div>
    </SkeletonPage>
  );
}
