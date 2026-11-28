import { CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton back actions={2} />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <CardSkeleton lines={6} className="h-fit" />
        <CardSkeleton lines={8} className="h-fit md:col-span-2" />
      </div>
    </SkeletonPage>
  );
}
