import { TablePageSkeleton } from "@/components/skeletons";

export default function Loading() {
  return <TablePageSkeleton ask={false} columns={6} filters={4} />;
}
