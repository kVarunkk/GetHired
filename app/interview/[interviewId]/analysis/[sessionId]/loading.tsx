import { AskBoxSkeleton, CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton back actions={1} />
      <AskBoxSkeleton />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          <CardSkeleton lines={4} />
          <CardSkeleton lines={6} />
        </div>
        <CardSkeleton lines={5} className="h-fit" />
      </div>
    </SkeletonPage>
  );
}
