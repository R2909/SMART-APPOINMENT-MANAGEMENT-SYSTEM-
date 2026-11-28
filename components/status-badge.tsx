"use client";

import {
  CheckCircle2,
  CircleSlash2,
  Clock3,
  XCircle,
  AlertCircle,
} from "lucide-react";

import type { AppointmentStatus } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { localizeStatus } from "@/lib/i18n/data";
import { cn } from "@/lib/utils";

const config: Record<
  AppointmentStatus,
  { className: string; Icon: typeof Clock3 }
> = {
  pending: {
    className: "border-warning/30 bg-warning/10 text-warning",
    Icon: Clock3,
  },
  confirmed: {
    className: "border-success/30 bg-success/10 text-success",
    Icon: CheckCircle2,
  },
  completed: {
    className: "border-border bg-muted text-muted-foreground",
    Icon: CheckCircle2,
  },
  cancelled: {
    className: "border-destructive/30 bg-destructive/10 text-destructive",
    Icon: XCircle,
  },
  no_show: {
    className: "border-warning/30 bg-warning/10 text-warning",
    Icon: AlertCircle,
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: AppointmentStatus;
  className?: string;
}) {
  const { locale } = useI18n();
  const item = config[status] ?? {
    className: "",
    Icon: CircleSlash2,
  };
  const Icon = item.Icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold",
        item.className,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {localizeStatus(locale, status)}
    </span>
  );
}
