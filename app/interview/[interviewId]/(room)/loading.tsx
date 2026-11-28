import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonPage } from "@/components/skeletons";

// The interview room fills the screen: a top bar, the voice panel and the transcript.
export default function Loading() {
  return (
    <SkeletonPage className="mb-0 h-dvh gap-0 p-0">
      <div className="flex items-center gap-3 border-b px-4 py-3 sm:px-6">
        <Skeleton className="h-4 w-4" />
        <Skeleton className="h-5 w-56 max-w-full" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-12">
        <div className="flex flex-col items-center justify-center gap-4 border-b p-6 md:col-span-5 md:border-b-0 md:border-r">
          <Skeleton className="h-32 w-32 rounded-full" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="flex flex-col gap-4 p-4 md:col-span-7">
          <Skeleton className="h-16 w-3/4 rounded-xl" />
          <Skeleton className="h-16 w-2/3 self-end rounded-xl" />
          <Skeleton className="h-16 w-3/4 rounded-xl" />
        </div>
      </div>
    </SkeletonPage>
  );
}
