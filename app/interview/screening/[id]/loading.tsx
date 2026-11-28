import { CardSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton back />
      <CardSkeleton lines={5} className="max-w-3xl" />
      <CardSkeleton lines={3} className="max-w-3xl" />
    </SkeletonPage>
  );
}
