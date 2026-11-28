import { Skeleton } from "@/components/ui/skeleton";
import {
  AskBoxSkeleton,
  HeaderSkeleton,
  SkeletonPage,
  TableSkeleton,
} from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton actions={1} />
      <AskBoxSkeleton />
      <Skeleton className="h-10 w-72 max-w-full" />
      <TableSkeleton columns={4} />
    </SkeletonPage>
  );
}
