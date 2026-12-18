"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { bulkReviewPendingAppointmentsAction } from "@/app/_actions/admin";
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

type BulkDecision = "approve" | "reject";

export function BulkPendingActions({
  appointmentIds,
}: {
  appointmentIds: string[];
}) {
  const router = useRouter();
  const { t, tError } = useI18n();
  const [isPending, startTransition] = useTransition();
  const [decision, setDecision] = useState<BulkDecision | null>(null);
  const [reason, setReason] = useState("");

  const count = appointmentIds.length;
  const disabled = isPending || count === 0;

  function closeDialog() {
    if (isPending) return;
    setDecision(null);
    setReason("");
  }

  function execute() {
    if (!decision || count === 0) return;
    const current = decision;
    const trimmedReason = reason.trim();

    startTransition(async () => {
      const result = await bulkReviewPendingAppointmentsAction({
        appointmentIds,
        decision: current,
        ...(current === "reject" && trimmedReason
          ? { reason: trimmedReason }
          : {}),
      });

      if (!result.ok) {
        toast.error(tError(result.error.code, result.error.message));
        return;
      }

      const results = result.data.results;
      const okCount = results.filter((item) => item.ok).length;
      const failedCount = results.length - okCount;
      const summary =
        current === "approve"
          ? t("تم اعتماد {ok} وفشل {failed}.", {
              ok: okCount,
              failed: failedCount,
            })
          : t("تم رفض {ok} وفشل {failed}.", {
              ok: okCount,
              failed: failedCount,
            });

      if (failedCount === 0) {
        toast.success(`${t("تم تنفيذ الإجراء")}: ${summary}`);
      } else if (okCount > 0) {
        toast.warning(`${t("تم تنفيذ الإجراء")}: ${summary}`);
      } else {
        toast.error(summary);
      }

      setDecision(null);
      setReason("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        size="sm"
        onClick={() => setDecision("approve")}
        disabled={disabled}
      >
        {isPending && decision === "approve" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Check className="size-3.5" />
        )}
        {t("اعتماد الكل")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setDecision("reject")}
        disabled={disabled}
      >
        {isPending && decision === "reject" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <X className="size-3.5" />
        )}
        {t("رفض الكل")}
      </Button>

      <Dialog
        open={decision !== null}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decision === "reject"
                ? t("تأكيد رفض الطلبات المعلقة")
                : t("تأكيد اعتماد الطلبات المعلقة")}
            </DialogTitle>
            <DialogDescription>
              {decision === "reject"
                ? t("سيتم رفض {n} طلبًا معلقًا.", { n: count })
                : t("سيتم اعتماد {n} طلبًا معلقًا.", { n: count })}
            </DialogDescription>
          </DialogHeader>
          {decision === "reject" ? (
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              disabled={isPending}
              placeholder={t("اكتب سببًا مختصرًا (اختياري) لتوضيح القرار.")}
              aria-label={t("اكتب سببًا مختصرًا (اختياري) لتوضيح القرار.")}
            />
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={closeDialog}
              disabled={isPending}
            >
              {t("إلغاء")}
            </Button>
            <Button
              variant={decision === "reject" ? "destructive" : "default"}
              onClick={execute}
              disabled={isPending || count === 0}
            >
              {isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
              {decision === "reject" ? t("تأكيد الرفض") : t("تأكيد")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
