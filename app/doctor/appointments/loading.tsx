import { Skeleton } from "@/components/ui/skeleton";

/** /doctor/appointments loading state (#12 / D9). */
export default function DoctorAppointmentsLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-11 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
      <div className="space-y-2 rounded-xl border border-border p-4">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-10 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
