import {
  AskBoxSkeleton,
  CardSkeleton,
  DocumentSkeleton,
  HeaderSkeleton,
  SkeletonPage,
} from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="gap-4">
      <HeaderSkeleton back eyebrow actions={2} />
      <AskBoxSkeleton />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <DocumentSkeleton className="h-fit md:col-span-2" />
        <div className="grid content-start gap-4">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
        </div>
      </div>
    </SkeletonPage>
  );
}
