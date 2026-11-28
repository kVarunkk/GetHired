import {
  AskBoxSkeleton,
  DocumentSkeleton,
  FormSkeleton,
  HeaderSkeleton,
  SkeletonPage,
} from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonPage>
      <HeaderSkeleton back />
      <AskBoxSkeleton />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <FormSkeleton fields={6} />
        <DocumentSkeleton className="hidden lg:flex" />
      </div>
    </SkeletonPage>
  );
}
