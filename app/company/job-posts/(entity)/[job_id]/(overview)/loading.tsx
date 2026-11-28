import {
  AskBoxSkeleton,
  CardGridSkeleton,
  DocumentSkeleton,
  SkeletonPage,
} from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage className="p-0">
      <AskBoxSkeleton />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <DocumentSkeleton className="xl:col-span-2" />
        <CardGridSkeleton count={4} lines={2} className="content-start gap-4 sm:grid-cols-2 xl:grid-cols-1" />
      </div>
    </SkeletonPage>
  );
}
