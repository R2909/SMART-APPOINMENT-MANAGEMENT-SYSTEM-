"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import {
  cancelAppointmentAction,
  getAvailabilityAction,
  rescheduleAppointmentAction,
} from "@/app/_actions/booking";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TimeSlot } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

type Day = { date: string; label: string; short: string };

export function AppointmentActions({
  appointmentId,
  doctorId,
  serviceId,
  days,
  canCancel,
  canReschedule,
  appointmentStatus = "pending",
  actorRole = "patient",
  isOwner = false,
}: {
  appointmentId: string;
  doctorId: string;
  serviceId: string;
  days: Day[];
  canCancel: boolean;
  canReschedule: boolean;
  appointmentStatus?: string;
  actorRole?: "patient" | "doctor" | "admin";
  isOwner?: boolean;
}) {
  const router = useRouter();
  const { t, tError } = useI18n();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(days[0]?.date ?? "");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotStart, setSlotStart] = useState("");
  const [isPending, startTransition] = useTransition();
  const [isLoading, startLoading] = useTransition();

  useEffect(() => {
    if (!rescheduleOpen || !date) return;
    startLoading(async () => {
      const result = await getAvailabilityAction(doctorId, serviceId, date);
      if (result.ok) setSlots(result.data);
      else setSlots([]);
    });
  }, [rescheduleOpen, date, doctorId, serviceId]);

  function cancel() {
    startTransition(async () => {
      const result = await cancelAppointmentAction(appointmentId, reason);
      if (result.ok) {
        toast.success(t("تم إلغاء الموعد"));
        setCancelOpen(false);
        router.refresh();
      } else {
        toast.error(tError(result.error.code, result.error.message));
      }
    });
  }

  const keepsConfirmed =
    appointmentStatus === "confirmed" &&
    (actorRole === "admin" || (actorRole === "doctor" && isOwner));

  function reschedule() {
    if (!slotStart) return;
    startTransition(async () => {
      const result = await rescheduleAppointmentAction(
        appointmentId,
        slotStart,
      );
      if (result.ok) {
        toast.success(
          result.data.status === "confirmed"
            ? t("تمت إعادة جدولة الموعد")
            : t("تم إرسال طلب إعادة الجدولة"),
        );
        setRescheduleOpen(false);
        router.refresh();
      } else {
        toast.error(tError(result.error.code, result.error.message));
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canReschedule ? (
        <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <CalendarClock className="size-4" />
              {t("إعادة جدولة")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("إعادة جدولة الموعد")}</DialogTitle>
              <DialogDescription>
                {keepsConfirmed
                  ? t(
                      "اختر وقتًا جديدًا. سيبقى الموعد مؤكدًا بعد إعادة الجدولة.",
                    )
                  : t(
                      "اختر وقتًا جديدًا. سيعود الطلب لحالة الانتظار حتى توافق الإدارة.",
                    )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {days.map((day) => (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setDate(day.date)}
                    className={cn(
                      "min-w-14 rounded-lg border px-2 py-2 text-center text-xs",
                      date === day.date
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    <span className="block text-[10px]">{day.short}</span>
                    <span className="block font-bold">{day.label}</span>
                  </button>
                ))}
              </div>
              {isLoading ? (
                <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  {t("جاري تحميل الأوقات...")}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {slots.map((slot) => (
                    <button
                      key={slot.startAt}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSlotStart(slot.startAt)}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-xs font-semibold",
                        slotStart === slot.startAt
                          ? "border-primary bg-primary text-primary-foreground"
                          : slot.available
                            ? "border-border text-muted-foreground hover:border-primary"
                            : "cursor-not-allowed border-dashed opacity-40",
                      )}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                onClick={reschedule}
                disabled={!slotStart || isPending}
                className="w-full"
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {t("تأكيد إعادة الجدولة")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {canCancel ? (
        <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive">
              <XCircle className="size-4" />
              {t("إلغاء الموعد")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("إلغاء الموعد")}</DialogTitle>
              <DialogDescription>
                {t(
                  "سيتم تحرير الوقت للآخرين. يمكنك إضافة سبب اختياري.",
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="cancel-reason">
                {t("سبب الإلغاء (اختياري)")}
              </Label>
              <Textarea
                id="cancel-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={t("مثال: ظرف طارئ")}
                maxLength={200}
              />
            </div>
            <DialogFooter>
              <Button
                variant="destructive"
                onClick={cancel}
                disabled={isPending}
                className="w-full"
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {t("تأكيد الإلغاء")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
