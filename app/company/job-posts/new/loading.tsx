import { CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="mb-0 pb-0">
      <HeaderSkeleton back />
      <CardSkeleton lines={10} />
      <CardSkeleton lines={4} />
    </SkeletonPage>
  );
}
