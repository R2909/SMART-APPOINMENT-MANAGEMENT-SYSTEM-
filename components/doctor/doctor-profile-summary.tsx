/**
 * Compact doctor identity shown in the `/doctor` shell next to the nav.
 * Presentational only: the layout resolves and localizes the doctor
 * (`app/doctor/layout.tsx`), pages stay unaware of it.
 */
export function DoctorProfileSummary({
  name,
  title,
  initial,
}: {
  name: string;
  title: string;
  initial: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary"
      >
        {initial}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="truncate text-xs text-muted-foreground">{title}</p>
      </div>
    </div>
  );
}
