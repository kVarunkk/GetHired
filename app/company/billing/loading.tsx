import {
  AskBoxSkeleton,
  CardGridSkeleton,
  CardSkeleton,
  HeaderSkeleton,
  SkeletonPage,
  TitledListSkeleton,
} from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="gap-8">
      <HeaderSkeleton />
      <AskBoxSkeleton />
      <CardSkeleton lines={2} />
      <TitledListSkeleton rows={5} />
      <CardGridSkeleton lines={4} className="sm:grid-cols-3" />
    </SkeletonPage>
  );
}
