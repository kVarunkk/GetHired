import { CardSkeleton, DocumentSkeleton, SectionSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <SectionSkeleton>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <CardSkeleton lines={5} className="h-fit" />
        <DocumentSkeleton className="lg:col-span-2" />
      </div>
    </SectionSkeleton>
  );
}
