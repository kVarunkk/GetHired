import { Skeleton } from "@/components/ui/skeleton";
import {
  AskBoxSkeleton,
  CardSkeleton,
  DocumentSkeleton,
  HeaderSkeleton,
  ListSkeleton,
  SkeletonPage,
} from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton back actions={1} />
      <AskBoxSkeleton />
      <ListSkeleton rows={2} />
      <div className="flex gap-2">
        <Skeleton className="h-6 w-6" />
        <Skeleton className="h-6 w-6" />
        <Skeleton className="h-6 w-6" />
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <CardSkeleton lines={6} className="h-fit" />
        <DocumentSkeleton className="md:col-span-2" />
      </div>
    </SkeletonPage>
  );
}
