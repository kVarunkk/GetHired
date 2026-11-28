import { CardSkeleton, SectionSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <SectionSkeleton>
      <CardSkeleton lines={10} />
      <CardSkeleton lines={4} />
    </SectionSkeleton>
  );
}
