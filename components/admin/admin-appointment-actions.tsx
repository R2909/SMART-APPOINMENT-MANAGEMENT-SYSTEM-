"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import {
  adminCancelAppointmentAction,
  approveAppointmentAction,
  rejectAppointmentAction,
} from "@/app/_actions/admin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";

export function AdminAppointmentActions({
  appointmentId,
  status,
}: {
  appointmentId: string;
  status: string;
}) {
  const router = useRouter();
  const { t, tError } = useI18n();
  const [isPending, startTransition] = useTransition();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");

  function approve() {
    startTransition(async () => {
      const result = await approveAppointmentAction(appointmentId);
      if (result.ok) {
        toast.success(t("تم تأكيد الموعد"));
        router.refresh();
      } else toast.error(tError(result.error.code, result.error.message));
    });
  }

  function reject() {
    startTransition(async () => {
      const result = await rejectAppointmentAction(appointmentId, reason);
      if (result.ok) {
        toast.success(t("تم رفض الطلب"));
        setRejectOpen(false);
        router.refresh();
      } else toast.error(tError(result.error.code, result.error.message));
    });
  }

  function adminCancel() {
    startTransition(async () => {
      const result = await adminCancelAppointmentAction(
        appointmentId,
        t("إلغاء إداري"),
      );
      if (result.ok) {
        toast.success(t("تم إلغاء الموعد"));
        router.refresh();
      } else toast.error(tError(result.error.code, result.error.message));
    });
  }

  if (status === "pending") {
    return (
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" onClick={approve} disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Check className="size-3.5" />
          )}
          {t("تأكيد")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setRejectOpen(true)}
          disabled={isPending}
        >
          <X className="size-3.5" />
          {t("رفض")}
        </Button>
        <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("رفض طلب الموعد")}</DialogTitle>
              <DialogDescription>
                {t("اكتب سببًا مختصرًا (اختياري) لتوضيح القرار.")}
              </DialogDescription>
            </DialogHeader>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("مثال: تعارض في جدول الطبيب")}
            />
            <DialogFooter>
              <Button
                variant="destructive"
                onClick={reject}
                disabled={isPending}
                className="w-full"
              >
                {t("تأكيد الرفض")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (status === "confirmed") {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={adminCancel}
        disabled={isPending}
      >
        <X className="size-3.5" />
        {t("إلغاء إداري")}
      </Button>
    );
  }

  return <span className="text-xs text-muted-foreground">—</span>;
}
