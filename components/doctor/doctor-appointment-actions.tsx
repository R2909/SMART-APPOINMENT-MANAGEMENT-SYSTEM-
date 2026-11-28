"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, UserX } from "lucide-react";
import { toast } from "sonner";

import {
  completeAppointmentAction,
  noShowAppointmentAction,
} from "@/app/_actions/doctor";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export function DoctorAppointmentActions({
  appointmentId,
  status,
}: {
  appointmentId: string;
  status: string;
}) {
  const router = useRouter();
  const { t, tError } = useI18n();
  const [isPending, startTransition] = useTransition();

  if (status !== "confirmed") {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  function run(action: "complete" | "no_show") {
    startTransition(async () => {
      const result =
        action === "complete"
          ? await completeAppointmentAction(appointmentId)
          : await noShowAppointmentAction(appointmentId);
      if (result.ok) {
        toast.success(
          action === "complete"
            ? t("تم إكمال الموعد")
            : t("تم تسجيل عدم الحضور"),
        );
        router.refresh();
      } else {
        toast.error(tError(result.error.code, result.error.message));
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      <Button size="sm" onClick={() => run("complete")} disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <CheckCircle2 className="size-3.5" />
        )}
        {t("إكمال")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => run("no_show")}
        disabled={isPending}
      >
        <UserX className="size-3.5" />
        {t("لم يحضر")}
      </Button>
    </div>
  );
}
