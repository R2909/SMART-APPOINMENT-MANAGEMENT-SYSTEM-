import { Skeleton } from "@/components/ui/skeleton";

/** /doctor/schedule loading state (#12 / D9). */
export default function DoctorScheduleLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="space-y-3 rounded-xl border border-border p-4">
        {Array.from({ length: 7 }).map((_, index) => (
          <Skeleton key={index} className="h-12 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-10 w-40 rounded-xl" />
    </div>
  );
}
