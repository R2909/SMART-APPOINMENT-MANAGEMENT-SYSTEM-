"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { updateAvailabilityAction } from "@/app/_actions/doctor";
import {
  buildExceptions,
  buildWeek,
  diffSchedule,
  mapServerFieldErrors,
  toSchedulePayload,
  validateDraft,
  weekdayName,
  type ExceptionDraft,
  type ExceptionLike,
  type RuleDraft,
  type RuleLike,
} from "@/components/doctor/availability-draft";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

type ActionError = { code: string; message: string };

/**
 * Weekly rules + date exceptions for the signed-in doctor.
 *
 * `updateDoctorSchedule` replaces the whole rule set
 * (`lib/services/schedule.ts:159-164`), so saving is a two-step flow: local
 * validation, then an explicit confirmation that lists what is added, changed
 * and removed. Nothing is written until the doctor confirms.
 */
export function AvailabilityEditor({
  initialRules,
  initialExceptions,
  upcomingCount,
  today,
}: {
  initialRules: RuleLike[];
  initialExceptions: ExceptionLike[];
  /** Upcoming appointments for this doctor, used only for the confirmation warning. */
  upcomingCount: number;
  /** Clinic-local today (`YYYY-MM-DD`) used as the default new exception date. */
  today: string;
}) {
  const { locale, t, tError } = useI18n();
  const router = useRouter();

  const [baseline, setBaseline] = useState(() => ({
    rules: initialRules,
    exceptions: initialExceptions,
  }));
  const [week, setWeek] = useState<RuleDraft[]>(() => buildWeek(initialRules));
  const [exceptions, setExceptions] = useState<ExceptionDraft[]>(() =>
    buildExceptions(initialExceptions),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<ActionError | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const orderRef = useRef<{ ruleOrder: number[]; exceptionOrder: string[] }>({
    ruleOrder: [],
    exceptionOrder: [],
  });

  const diff = useMemo(
    () =>
      diffSchedule(baseline.rules, baseline.exceptions, week, exceptions),
    [baseline, week, exceptions],
  );
  const dirty = diff.hasChanges;

  function updateRule(weekday: number, patch: Partial<RuleDraft>) {
    setWeek((current) =>
      current.map((rule) =>
        rule.weekday === weekday ? { ...rule, ...patch } : rule,
      ),
    );
  }

  function updateException(id: string, patch: Partial<ExceptionDraft>) {
    setExceptions((current) =>
      current.map((exception) =>
        exception.id === id ? { ...exception, ...patch } : exception,
      ),
    );
  }

  function addException() {
    const date = exceptions.some((exception) => exception.date === today)
      ? ""
      : today;
    setExceptions((current) => [
      ...current,
      {
        id: `draft-new-${Date.now()}-${current.length}`,
        date,
        isClosed: true,
        startTime: "09:00",
        endTime: "17:00",
        note: "",
      },
    ]);
  }

  function removeException(id: string) {
    setExceptions((current) =>
      current.filter((exception) => exception.id !== id),
    );
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`exceptions.${id}.`)) delete next[key];
      }
      return next;
    });
  }

  function resetDraft() {
    setWeek(buildWeek(baseline.rules));
    setExceptions(buildExceptions(baseline.exceptions));
    setErrors({});
    setActionError(null);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    const validation = validateDraft(week, exceptions);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setConfirmOpen(true);
  }

  function confirmSave() {
    const payload = toSchedulePayload(week, exceptions);
    orderRef.current = {
      ruleOrder: payload.ruleOrder,
      exceptionOrder: payload.exceptionOrder,
    };

    startTransition(async () => {
      const result = await updateAvailabilityAction({
        rules: payload.rules,
        exceptions: payload.exceptions,
      });

      if (result.ok) {
        setConfirmOpen(false);
        setActionError(null);
        setErrors({});
        setBaseline({
          rules: result.data.rules,
          exceptions: result.data.exceptions,
        });
        setWeek(buildWeek(result.data.rules));
        setExceptions(buildExceptions(result.data.exceptions));
        toast.success(t("تم حفظ أوقات العمل."));
        router.refresh();
        return;
      }

      setConfirmOpen(false);
      setActionError({
        code: result.error.code,
        message: result.error.message,
      });
      setErrors(mapServerFieldErrors(result.error.fieldErrors, orderRef.current));
    });
  }

  const errorList = Object.entries(errors).filter(([key]) => key !== "form");
  const formError = errors.form;

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {actionError ? (
        <Alert variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            {actionError.code === "SCHEDULE_CONFLICTS"
              ? t("تعارض مع مواعيد قائمة")
              : t("لم يتم حفظ أوقات العمل")}
          </AlertTitle>
          <AlertDescription>
            <p>{tError(actionError.code, actionError.message)}</p>
            {actionError.code === "SCHEDULE_CONFLICTS" ? (
              <p className="mt-2 text-xs">
                {t(
                  "عدّل الفترات المتعارضة ثم أعد المحاولة. لم يتم استبدال القواعد الحالية.",
                )}
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {formError ? (
        <Alert variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>{t("راجع النموذج")}</AlertTitle>
          <AlertDescription>
            <p>{formError}</p>
            {errorList.length > 0 ? (
              <ul className="mt-2 list-inside list-disc text-xs">
                {errorList.map(([key, message]) => (
                  <li key={key}>{message}</li>
                ))}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("القاعدة الأسبوعية")}</CardTitle>
          <CardDescription>
            {t(
              "حدّد أيام العمل، وقت البداية والنهاية، مدة الجلسة، والفاصل بين الجلسات.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {week.map((rule) => {
            const day = weekdayName(locale, rule.weekday);
            const key = `rules.${rule.weekday}`;
            const startError = errors[`${key}.startTime`];
            const endError = errors[`${key}.endTime`];
            const slotError = errors[`${key}.slotMinutes`];
            const bufferError = errors[`${key}.bufferMinutes`];

            return (
              <div
                key={rule.weekday}
                className={cn(
                  "rounded-xl border border-border p-3 transition-colors",
                  rule.enabled ? "bg-card" : "bg-muted/40",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 text-sm font-medium">
                    <Checkbox
                      checked={rule.enabled}
                      onCheckedChange={(checked) =>
                        updateRule(rule.weekday, { enabled: checked === true })
                      }
                      aria-label={t("العمل يوم {day}", { day })}
                    />
                    <span>{day}</span>
                  </label>
                  {!rule.enabled ? (
                    <span className="text-xs text-muted-foreground">
                      {t("غير متاح")}
                    </span>
                  ) : null}
                </div>

                {rule.enabled ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label htmlFor={`${key}-start`} className="text-xs">
                        {t("من")}
                      </Label>
                      <Input
                        id={`${key}-start`}
                        type="time"
                        dir="ltr"
                        value={rule.startTime}
                        onChange={(event) =>
                          updateRule(rule.weekday, {
                            startTime: event.target.value,
                          })
                        }
                        aria-invalid={startError ? true : undefined}
                        aria-describedby={
                          startError ? `${key}-start-error` : undefined
                        }
                      />
                      {startError ? (
                        <p
                          id={`${key}-start-error`}
                          className="text-xs text-destructive"
                        >
                          {startError}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`${key}-end`} className="text-xs">
                        {t("إلى")}
                      </Label>
                      <Input
                        id={`${key}-end`}
                        type="time"
                        dir="ltr"
                        value={rule.endTime}
                        onChange={(event) =>
                          updateRule(rule.weekday, {
                            endTime: event.target.value,
                          })
                        }
                        aria-invalid={endError ? true : undefined}
                        aria-describedby={
                          endError ? `${key}-end-error` : undefined
                        }
                      />
                      {endError ? (
                        <p
                          id={`${key}-end-error`}
                          className="text-xs text-destructive"
                        >
                          {endError}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`${key}-slot`} className="text-xs">
                        {t("مدة الجلسة (دقيقة)")}
                      </Label>
                      <Input
                        id={`${key}-slot`}
                        type="number"
                        inputMode="numeric"
                        min={5}
                        max={240}
                        step={5}
                        dir="ltr"
                        value={rule.slotMinutes}
                        onChange={(event) =>
                          updateRule(rule.weekday, {
                            slotMinutes: Number(event.target.value),
                          })
                        }
                        aria-invalid={slotError ? true : undefined}
                        aria-describedby={
                          slotError ? `${key}-slot-error` : undefined
                        }
                      />
                      {slotError ? (
                        <p
                          id={`${key}-slot-error`}
                          className="text-xs text-destructive"
                        >
                          {slotError}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`${key}-buffer`} className="text-xs">
                        {t("الفاصل (دقيقة)")}
                      </Label>
                      <Input
                        id={`${key}-buffer`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        step={5}
                        dir="ltr"
                        value={rule.bufferMinutes}
                        onChange={(event) =>
                          updateRule(rule.weekday, {
                            bufferMinutes: Number(event.target.value),
                          })
                        }
                        aria-invalid={bufferError ? true : undefined}
                        aria-describedby={
                          bufferError ? `${key}-buffer-error` : undefined
                        }
                      />
                      {bufferError ? (
                        <p
                          id={`${key}-buffer-error`}
                          className="text-xs text-destructive"
                        >
                          {bufferError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("الاستثناءات")}</CardTitle>
          <CardDescription>
            {t(
              "أغلق يومًا كاملًا أو حدّد ساعات عمل مختلفة لتاريخ محدد مثل الإجازات.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {exceptions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              {t("لا توجد استثناءات. أيام عملك تتبع القاعدة الأسبوعية.")}
            </p>
          ) : null}

          {exceptions.map((exception) => {
            const key = `exceptions.${exception.id}`;
            const dateError = errors[`${key}.date`];
            const startError = errors[`${key}.startTime`];
            const endError = errors[`${key}.endTime`];
            const noteError = errors[`${key}.note`];

            return (
              <div
                key={exception.id}
                className="space-y-3 rounded-xl border border-border p-3"
              >
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1 space-y-1">
                    <Label htmlFor={`${key}-date`} className="text-xs">
                      {t("التاريخ")}
                    </Label>
                    <Input
                      id={`${key}-date`}
                      type="date"
                      dir="ltr"
                      value={exception.date}
                      onChange={(event) =>
                        updateException(exception.id, {
                          date: event.target.value,
                        })
                      }
                      aria-invalid={dateError ? true : undefined}
                      aria-describedby={
                        dateError ? `${key}-date-error` : undefined
                      }
                    />
                    {dateError ? (
                      <p
                        id={`${key}-date-error`}
                        className="text-xs text-destructive"
                      >
                        {dateError}
                      </p>
                    ) : null}
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <Checkbox
                      checked={exception.isClosed}
                      onCheckedChange={(checked) =>
                        updateException(exception.id, {
                          isClosed: checked === true,
                        })
                      }
                      aria-label={t("مغلق طوال اليوم")}
                    />
                    <span>{t("مغلق طوال اليوم")}</span>
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="mb-0.5 text-muted-foreground hover:text-destructive"
                    onClick={() => removeException(exception.id)}
                    aria-label={t("حذف الاستثناء")}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                {!exception.isClosed ? (
                  <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
                    <div className="space-y-1">
                      <Label htmlFor={`${key}-start`} className="text-xs">
                        {t("من")}
                      </Label>
                      <Input
                        id={`${key}-start`}
                        type="time"
                        dir="ltr"
                        value={exception.startTime}
                        onChange={(event) =>
                          updateException(exception.id, {
                            startTime: event.target.value,
                          })
                        }
                        aria-invalid={startError ? true : undefined}
                        aria-describedby={
                          startError ? `${key}-start-error` : undefined
                        }
                      />
                      {startError ? (
                        <p
                          id={`${key}-start-error`}
                          className="text-xs text-destructive"
                        >
                          {startError}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`${key}-end`} className="text-xs">
                        {t("إلى")}
                      </Label>
                      <Input
                        id={`${key}-end`}
                        type="time"
                        dir="ltr"
                        value={exception.endTime}
                        onChange={(event) =>
                          updateException(exception.id, {
                            endTime: event.target.value,
                          })
                        }
                        aria-invalid={endError ? true : undefined}
                        aria-describedby={
                          endError ? `${key}-end-error` : undefined
                        }
                      />
                      {endError ? (
                        <p
                          id={`${key}-end-error`}
                          className="text-xs text-destructive"
                        >
                          {endError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1">
                  <Label htmlFor={`${key}-note`} className="text-xs">
                    {t("ملاحظة")}
                  </Label>
                  <Textarea
                    id={`${key}-note`}
                    rows={2}
                    maxLength={220}
                    value={exception.note}
                    onChange={(event) =>
                      updateException(exception.id, {
                        note: event.target.value,
                      })
                    }
                    placeholder={t("مثال: إجازة يوم واحد")}
                    aria-invalid={noteError ? true : undefined}
                    aria-describedby={noteError ? `${key}-note-error` : undefined}
                  />
                  {noteError ? (
                    <p
                      id={`${key}-note-error`}
                      className="text-xs text-destructive"
                    >
                      {noteError}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}

          <Button type="button" variant="outline" size="sm" onClick={addException}>
            <CalendarPlus className="size-4" aria-hidden="true" />
            {t("إضافة استثناء")}
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
        <p className="text-xs text-muted-foreground">
          {dirty
            ? t("لديك تغييرات غير محفوظة.")
            : t("أوقات العمل مطابقة للمحفوظ.")}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={resetDraft}
            disabled={!dirty || isPending}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {t("تجاهل التغييرات")}
          </Button>
          <Button type="submit" disabled={!dirty || isPending}>
            {isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            {t("حفظ أوقات العمل")}
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("تأكيد استبدال أوقات العمل")}</DialogTitle>
            <DialogDescription>
              {t(
                "الحفظ يستبدل القواعد الأسبوعية الحالية بالكامل. راجع الملخص قبل التأكيد.",
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 text-sm">
            <ChangeRow
              label={t("أيام ستُضاف")}
              days={diff.added.map((weekday) => weekdayName(locale, weekday))}
            />
            <ChangeRow
              label={t("أيام ستُعدّل")}
              days={diff.changed.map((weekday) => weekdayName(locale, weekday))}
            />
            <ChangeRow
              label={t("أيام ستُزال")}
              days={diff.removed.map((weekday) => weekdayName(locale, weekday))}
            />
            <p className="text-xs text-muted-foreground">
              {t("الاستثناءات: +{added} / -{removed}", {
                added: diff.exceptionsAdded,
                removed: diff.exceptionsRemoved,
              })}
              {diff.exceptionsChanged
                ? ` · ${t("تعديل على استثناءات قائمة")}`
                : null}
            </p>

            {upcomingCount > 0 ? (
              <Alert>
                <ShieldAlert aria-hidden="true" />
                <AlertTitle>{t("لديك مواعيد قادمة")}</AlertTitle>
                <AlertDescription>
                  {t(
                    "يوجد {count} موعدًا قادمًا. استبدال القواعد لا يلغيها، لكن تأكد أن الأوقات الجديدة تغطيها.",
                    { count: upcomingCount },
                  )}
                </AlertDescription>
              </Alert>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={isPending}
            >
              {t("إلغاء")}
            </Button>
            <Button type="button" onClick={confirmSave} disabled={isPending}>
              {isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {t("تأكيد الاستبدال")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}

function ChangeRow({ label, days }: { label: string; days: string[] }) {
  if (days.length === 0) return null;
  return (
    <p className="text-xs">
      <span className="font-medium">{label}: </span>
      <span className="text-muted-foreground">{days.join(" · ")}</span>
    </p>
  );
}
