"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Loader2,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { toast } from "sonner";

import {
  createAppointmentAction,
  getAvailabilityAction,
} from "@/app/_actions/booking";
import { guestLoginAction } from "@/app/_actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type {
  DoctorWithDepartment,
  GenderPreference,
  Service,
  SessionType,
  TimeSlot,
} from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { localizeLanguage, localizeSessionType } from "@/lib/i18n/data";
import { cn } from "@/lib/utils";

type Day = { date: string; label: string; short: string; weekday: string };
type Link = { doctorId: string; serviceId: string };

const steps = [
  { id: 1, label: "الخدمة" },
  { id: 2, label: "الطبيب والوقت" },
  { id: 3, label: "بياناتك" },
  { id: 4, label: "المراجعة" },
];

export function BookingWizard({
  services,
  doctors,
  links,
  days,
  initialServiceId,
  initialDoctorId,
  initialSlot,
  isAuthenticated,
}: {
  services: Service[];
  doctors: DoctorWithDepartment[];
  links: Link[];
  days: Day[];
  initialServiceId?: string;
  initialDoctorId?: string;
  initialSlot?: string;
  isAuthenticated: boolean;
}) {
  const { locale, t, tError } = useI18n();
  const [step, setStep] = useState(initialServiceId ? 2 : 1);
  const [serviceId, setServiceId] = useState(initialServiceId ?? "");
  const [doctorId, setDoctorId] = useState(initialDoctorId ?? "");
  const [date, setDate] = useState(days[0]?.date ?? "");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotStart, setSlotStart] = useState(initialSlot ?? "");
  const [sessionType, setSessionType] = useState<SessionType>("in_person");
  const [genderPreference, setGenderPreference] =
    useState<GenderPreference>("any");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successId, setSuccessId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isLoadingSlots, startSlotsTransition] = useTransition();
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `key-${Date.now()}`,
  );

  const service = services.find((item) => item.id === serviceId);
  const doctor = doctors.find((item) => item.id === doctorId);
  const filteredDoctors = useMemo(
    () =>
      doctors.filter((item) =>
        links.some(
          (link) =>
            link.doctorId === item.id && link.serviceId === serviceId,
        ),
      ),
    [doctors, links, serviceId],
  );
  const selectedSlot = slots.find((slot) => slot.startAt === slotStart);

  useEffect(() => {
    if (!doctorId || !serviceId || !date) return;
    setSlotStart("");
    startSlotsTransition(async () => {
      const result = await getAvailabilityAction(doctorId, serviceId, date);
      if (result.ok) {
        setSlots(result.data);
      } else {
        setSlots([]);
        toast.error(result.error.message);
      }
    });
  }, [doctorId, serviceId, date]);

  useEffect(() => {
    if (doctor && !doctor.sessionTypes.includes(sessionType)) {
      setSessionType(doctor.sessionTypes[0] ?? "in_person");
    }
  }, [doctor, sessionType]);

  function chooseService(id: string) {
    setServiceId(id);
    setDoctorId("");
    setSlotStart("");
    setStep(2);
  }

  function validateDetails() {
    const errors: Record<string, string> = {};
    if (name.trim().length < 2) errors.name = t("أدخل الاسم الكامل.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = t("أدخل بريدًا إلكترونيًا صالحًا.");
    }
    if (!/^0?5\d{8}$/.test(phone.replace(/\s/g, ""))) {
      errors.phone = t("أدخل رقم جوال سعودي صالح (05xxxxxxxx).");
    }
    if (!consent) errors.consent = t("يجب الموافقة على سياسة الخصوصية.");
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function goNext() {
    setError("");
    if (step === 1 && !serviceId) {
      setError(t("اختر الخدمة أولًا."));
      return;
    }
    if (step === 2 && (!doctorId || !slotStart)) {
      setError(t("اختر الطبيب والوقت أولًا."));
      return;
    }
    if (step === 3 && !validateDetails()) return;
    setStep((current) => Math.min(4, current + 1));
  }

  function submit() {
    setError("");
    if (!doctor || !service || !slotStart) return;
    startTransition(async () => {
      const result = await createAppointmentAction({
        doctorId,
        serviceId,
        startAt: slotStart,
        sessionType,
        genderPreference,
        patientName: name,
        patientEmail: email,
        patientPhone: phone,
        reason,
        idempotencyKey,
      });
      if (result.ok) {
        setSuccessId(result.data.id);
        toast.success(t("تم إرسال طلب الحجز بنجاح"));
      } else {
        const message = tError(result.error.code, result.error.message);
        setError(message);
        setFieldErrors(result.error.fieldErrors ?? {});
        toast.error(message);
        if (result.error.code === "SLOT_TAKEN") {
          setStep(2);
          startSlotsTransition(async () => {
            const refreshed = await getAvailabilityAction(
              doctorId,
              serviceId,
              date,
            );
            if (refreshed.ok) setSlots(refreshed.data);
          });
        }
      }
    });
  }

  if (successId) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardContent className="space-y-5 py-10 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-success/10 text-success">
            <CheckCircle2 className="size-9" />
          </span>
          <div>
            <h2 className="text-2xl font-bold">{t("تم استلام طلبك")}</h2>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">
              {t(
                "موعدك الآن بانتظار موافقة فريق الإدارة. سنحدّث الحالة في صفحة مواعيدي، ويمكنك متابعة التفاصيل من هناك.",
              )}
            </p>
          </div>
          <div className="mx-auto max-w-sm rounded-xl bg-muted/60 p-4 text-sm">
            <p className="text-muted-foreground">{t("رقم الطلب")}</p>
            <p className="mt-1 font-mono text-base font-bold" dir="ltr">
              {successId}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("الحالة: بانتظار الموافقة")}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/appointments">{t("مواعيدي")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/appointments/${successId}`}>
                {t("تفاصيل الموعد")}
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/">{t("الرئيسية")}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3">
          {steps.map((item) => {
            const active = step === item.id;
            const done = step > item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => item.id < step && setStep(item.id)}
                className="flex flex-1 flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center"
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full border text-xs font-bold",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : done
                        ? "border-success bg-success/10 text-success"
                        : "border-border bg-background text-muted-foreground",
                  )}
                >
                  {done ? <Check className="size-4" /> : item.id}
                </span>
                <span
                  className={cn(
                    "text-[11px] font-medium",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {t(item.label)}
                </span>
              </button>
            );
          })}
        </div>

        {!isAuthenticated ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-warning/30 bg-warning/5 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold">
                {t("أنت تتصفح كزائر")}
              </p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                {t(
                  "يمكنك المتابعة كضيف، أو تسجيل الدخول لحفظ مواعيدك في حسابك.",
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <form action={guestLoginAction}>
                <Button type="submit" size="sm" variant="outline">
                  {t("متابعة كضيف")}
                </Button>
              </form>
              <Button asChild size="sm">
                <Link href="/login">{t("تسجيل الدخول")}</Link>
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}

        {step === 1 ? (
          <Card>
            <CardContent className="space-y-4 pt-5">
              <div>
                <h2 className="text-lg font-bold">{t("ما الذي تحتاجه؟")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    "اختر الخدمة الأقرب لحالتك. لا تقلق، يمكنك تغييرها لاحقًا.",
                  )}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {services.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => chooseService(item.id)}
                    className={cn(
                      "rounded-xl border p-4 text-start transition-colors hover:border-primary/40 hover:bg-muted/40",
                      serviceId === item.id
                        ? "border-primary bg-primary/5"
                        : "border-border",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold">{item.name}</p>
                      <span className="text-[11px] text-muted-foreground">
                        {item.durationMin} {t("دقيقة")}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">
                      {item.description}
                    </p>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {step === 2 ? (
          <Card>
            <CardContent className="space-y-5 pt-5">
              <div>
                <h2 className="text-lg font-bold">
                  {t("اختر الطبيب والوقت")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    "الأوقات معروضة بتوقيت مكة المكرمة، مع توقيت تركيا بجانبها.",
                  )}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {filteredDoctors.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDoctorId(item.id);
                      setSlotStart("");
                    }}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3 text-start transition-colors hover:border-primary/40",
                      doctorId === item.id
                        ? "border-primary bg-primary/5"
                        : "border-border",
                    )}
                  >
                    <Image
                      src={item.image}
                      alt=""
                      width={44}
                      height={44}
                      className="size-11 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {item.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground/80">
                        {item.languages.join(" · ")}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
              {filteredDoctors.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("لا يوجد أطباء لهذه الخدمة حاليًا.")}
                </p>
              ) : null}
              <Separator />
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <CalendarDays className="size-4" />
                  {t("اختر اليوم")}
                </p>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {days.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setDate(day.date)}
                      className={cn(
                        "min-w-16 rounded-xl border px-2 py-2 text-center transition-colors",
                        date === day.date
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:bg-muted",
                      )}
                    >
                      <span className="block text-[10px] opacity-80">
                        {day.weekday}
                      </span>
                      <span className="block text-sm font-bold">{day.short}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Clock3 className="size-4" />
                  {t("الأوقات المتاحة")}
                </p>
                {isLoadingSlots ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    {t("جاري تحميل الأوقات...")}
                  </div>
                ) : slots.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    {t("لا توجد أوقات لهذا اليوم. جرّب يومًا آخر أو طبيبًا آخر.")}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                    {slots.map((slot) => (
                      <button
                        key={slot.startAt}
                        type="button"
                        onClick={() => slot.available && setSlotStart(slot.startAt)}
                        aria-disabled={!slot.available}
                        aria-describedby={
                          !slot.available ? `slot-${slot.startAt}-reason` : undefined
                        }
                        className={cn(
                          "rounded-lg border px-2 py-2 text-center text-[11px] font-semibold transition-colors",
                          slotStart === slot.startAt
                            ? "border-primary bg-primary text-primary-foreground"
                            : slot.available
                              ? "border-border text-muted-foreground hover:border-primary hover:text-primary"
                              : "cursor-not-allowed border-dashed border-border/70 bg-muted/40 text-muted-foreground/50",
                        )}
                      >
                        <span className="block">{slot.label}</span>
                        {slot.secondaryLabel ? (
                          <span className="block text-[9px] opacity-70">
                            {slot.secondaryLabel}
                          </span>
                        ) : null}
                        {!slot.available ? (
                          <span id={`slot-${slot.startAt}-reason`} className="sr-only">
                            {t(slot.reason ?? "غير متاح")}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {step === 3 ? (
          <Card>
            <CardContent className="space-y-4 pt-5">
              <div>
                <h2 className="text-lg font-bold">{t("بياناتك")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    "نطلب الحد الأدنى من البيانات. سبب الزيارة اختياري ويظهر للطبيب فقط.",
                  )}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">{t("الاسم الكامل")}</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("مثال: سارة أحمد")}
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                  {fieldErrors.name ? (
                    <p className="text-xs text-destructive">{fieldErrors.name}</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">{t("رقم الجوال")}</Label>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="05xxxxxxxx"
                    dir="ltr"
                    aria-invalid={Boolean(fieldErrors.phone)}
                  />
                  {fieldErrors.phone ? (
                    <p className="text-xs text-destructive">{fieldErrors.phone}</p>
                  ) : null}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t("البريد الإلكتروني")}</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  dir="ltr"
                  aria-invalid={Boolean(fieldErrors.email)}
                />
                {fieldErrors.email ? (
                  <p className="text-xs text-destructive">{fieldErrors.email}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>{t("نوع الجلسة")}</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["in_person", "online"] as const).map((type) => {
                    const available = doctor?.sessionTypes.includes(type);
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={!available}
                        onClick={() => setSessionType(type)}
                        className={cn(
                          "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors",
                          sessionType === type
                            ? "border-primary bg-primary/5 text-primary"
                            : "border-border text-muted-foreground",
                          !available && "cursor-not-allowed opacity-50",
                        )}
                      >
                        {type === "online" ? (
                          <Video className="size-4" />
                        ) : (
                          <MapPin className="size-4" />
                        )}
                        {localizeSessionType(locale, type)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("تفضيل جنس المعالج (اختياري)")}</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ["any", "لا يهم"],
                    ["female", "معالجة"],
                    ["male", "معالج"],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        setGenderPreference(value as GenderPreference)
                      }
                      className={cn(
                        "rounded-xl border px-2 py-2 text-xs font-medium transition-colors",
                        genderPreference === value
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reason">{t("سبب الزيارة (اختياري)")}</Label>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={t(
                    "يمكنك كتابة سطر مختصر يساعد الطبيب على التحضير.",
                  )}
                  maxLength={300}
                />
                <p className="text-[11px] text-muted-foreground">
                  {reason.length}/300 · {t("لا يظهر في الإشعارات")}
                </p>
              </div>
              <label className="flex items-start gap-2 rounded-xl bg-muted/50 p-3 text-xs leading-6">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 size-4 accent-[var(--primary)]"
                />
                <span>
                  {t(
                    "أوافق على سياسة الخصوصية، وأعلم أن هذا طلب حجز يحتاج موافقة الإدارة، وأن البيانات في هذا العرض تجريبية.",
                  )}
                </span>
              </label>
              {fieldErrors.consent ? (
                <p className="text-xs text-destructive">{fieldErrors.consent}</p>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {step === 4 ? (
          <Card>
            <CardContent className="space-y-4 pt-5">
              <h2 className="text-lg font-bold">{t("راجع طلبك")}</h2>
              <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
                <Row label={t("الخدمة")} value={service?.name ?? "-"} />
                <Row label={t("الطبيب")} value={doctor?.name ?? "-"} />
                <Row
                  label={t("الوقت")}
                  value={
                    selectedSlot
                      ? `${selectedSlot.label}${selectedSlot.secondaryLabel ? ` (${selectedSlot.secondaryLabel} ${t("بتوقيت تركيا")})` : ""}`
                      : "-"
                  }
                />
                <Row
                  label={t("نوع الجلسة")}
                  value={localizeSessionType(locale, sessionType)}
                />
                <Row label={t("الاسم")} value={name} />
                <Row label={t("الجوال")} value={phone} />
                <Row label={t("البريد")} value={email} />
                {reason ? (
                  <Row label={t("سبب الزيارة")} value={reason} />
                ) : null}
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-info/5 p-3 text-xs leading-6 text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-info" />
                <p>
                  {t(
                    "بعد الإرسال يصبح الموعد «بانتظار الموافقة». يمكنك الإلغاء أو التعديل حتى 24 ساعة قبل الموعد.",
                  )}
                </p>
              </div>
              {!isAuthenticated ? (
                <p className="rounded-xl bg-warning/5 p-3 text-xs text-warning">
                  {t("ستحتاج للمتابعة كضيف أو تسجيل الدخول قبل التأكيد.")}
                </p>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep((current) => Math.max(1, current - 1))}
            disabled={step === 1 || isPending}
          >
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {t("السابق")}
          </Button>
          {step < 4 ? (
            <Button type="button" onClick={goNext} disabled={isPending}>
              {t("التالي")}
              <ArrowLeft className="size-4 ltr:rotate-180" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={submit}
              disabled={isPending || !isAuthenticated}
            >
              {isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {t("تأكيد طلب الحجز")}
            </Button>
          )}
        </div>
      </div>

      <aside className="hidden lg:block">
        <Card className="sticky top-24">
          <CardContent className="space-y-4 pt-5">
            <p className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="size-4 text-primary" />
              {t("ملخص الحجز")}
            </p>
            <div className="space-y-2 text-sm">
              <Row label={t("الخدمة")} value={service?.name ?? t("لم تُحدد")} />
              <Row label={t("الطبيب")} value={doctor?.name ?? t("لم يُحدد")} />
              <Row
                label={t("الوقت")}
                value={
                  selectedSlot ? `${selectedSlot.label}` : t("لم يُحدد")
                }
              />
              <Row
                label={t("الجلسة")}
                value={localizeSessionType(locale, sessionType)}
              />
            </div>
            <Separator />
            <div className="space-y-2 text-xs text-muted-foreground">
              <p className="flex items-center gap-1.5">
                <LockKeyhole className="size-3.5 text-success" />
                {t("خصوصية تامة وبيانات محدودة.")}
              </p>
              <p className="flex items-center gap-1.5">
                <Clock3 className="size-3.5 text-primary" />
                {t("إلغاء مجاني حتى 24 ساعة قبل الموعد.")}
              </p>
              <p className="flex items-center gap-1.5">
                <Badge variant="outline" className="text-[10px]">
                  {t("بتوقيت مكة")}
                </Badge>
                <span>{t("+ توقيت تركيا بجانب كل وقت")}</span>
              </p>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="text-end font-medium">{value}</span>
    </div>
  );
}
