"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { updateDoctorProfileAction } from "@/app/_actions/doctor";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";
import type { SessionType } from "@/lib/domain/types";

export interface ProfileEditorValue {
  name: string;
  title: string;
  bio: string;
  phone: string;
  languages: string[];
  sessionTypes: SessionType[];
}

const LANGUAGE_OPTIONS = [
  "العربية",
  "الإنجليزية",
  "الهندية",
  "الفرنسية",
  "الألمانية",
  "الكورية",
  "الروسية",
  "الأردية",
];

const SESSION_TYPE_OPTIONS: SessionType[] = ["in_person", "online"];

function serialize(value: ProfileEditorValue): string {
  return JSON.stringify({
    ...value,
    languages: [...value.languages].sort(),
    sessionTypes: [...value.sessionTypes].sort(),
  });
}

export function ProfileEditor({
  initialProfile,
}: {
  initialProfile: ProfileEditorValue;
}) {
  const router = useRouter();
  const { t, tError } = useI18n();
  const [saved, setSaved] = useState<ProfileEditorValue>(initialProfile);
  const [values, setValues] = useState<ProfileEditorValue>(initialProfile);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const languageOptions = Array.from(
    new Set([...LANGUAGE_OPTIONS, ...initialProfile.languages]),
  );
  const dirty = serialize(values) !== serialize(saved);

  function update<K extends keyof ProfileEditorValue>(
    key: K,
    value: ProfileEditorValue[K],
  ) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  function toggleLanguage(language: string) {
    update(
      "languages",
      values.languages.includes(language)
        ? values.languages.filter((item) => item !== language)
        : [...values.languages, language],
    );
  }

  function toggleSessionType(type: SessionType) {
    update(
      "sessionTypes",
      values.sessionTypes.includes(type)
        ? values.sessionTypes.filter((item) => item !== type)
        : [...values.sessionTypes, type],
    );
  }

  function handleReset() {
    setValues(saved);
    setFieldErrors({});
    setError(null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await updateDoctorProfileAction({
        name: values.name,
        title: values.title,
        phone: values.phone,
        bio: values.bio,
        languages: values.languages,
        sessionTypes: values.sessionTypes,
      });
      if (result.ok) {
        const normalized: ProfileEditorValue = {
          name: result.data.doctor.name,
          title: result.data.doctor.title,
          bio: result.data.doctor.bio,
          phone: result.data.phone,
          languages: result.data.doctor.languages,
          sessionTypes: result.data.doctor.sessionTypes,
        };
        setValues(normalized);
        setSaved(normalized);
        toast.success(t("تم حفظ الملف الشخصي"));
        router.refresh();
      } else {
        setError({ code: result.error.code, message: result.error.message });
        setFieldErrors(result.error.fieldErrors ?? {});
        toast.error(tError(result.error.code, result.error.message));
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{tError(error.code, error.message)}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-name">{t("الاسم الكامل")}</Label>
          <Input
            id="profile-name"
            name="name"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            required
            minLength={2}
            maxLength={80}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={
              fieldErrors.name ? "profile-name-error" : undefined
            }
          />
          {fieldErrors.name ? (
            <p id="profile-name-error" className="text-xs text-destructive">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-title">{t("المسمى الوظيفي")}</Label>
          <Input
            id="profile-title"
            name="title"
            value={values.title}
            onChange={(event) => update("title", event.target.value)}
            required
            maxLength={120}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={
              fieldErrors.title ? "profile-title-error" : undefined
            }
          />
          {fieldErrors.title ? (
            <p id="profile-title-error" className="text-xs text-destructive">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="profile-phone">{t("رقم الجوال")}</Label>
        <Input
          id="profile-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          dir="ltr"
          value={values.phone}
          onChange={(event) => update("phone", event.target.value)}
          placeholder="05xxxxxxxx"
          maxLength={20}
          aria-invalid={Boolean(fieldErrors.phone)}
          aria-describedby={
            fieldErrors.phone ? "profile-phone-error" : undefined
          }
        />
        {fieldErrors.phone ? (
          <p id="profile-phone-error" className="text-xs text-destructive">
            {fieldErrors.phone}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("رقم تواصل خاص لا يظهر في الصفحة العامة.")}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="profile-bio">{t("نبذة عن الطبيب")}</Label>
        <Textarea
          id="profile-bio"
          name="bio"
          value={values.bio}
          onChange={(event) => update("bio", event.target.value)}
          rows={4}
          maxLength={600}
          aria-invalid={Boolean(fieldErrors.bio)}
          aria-describedby={fieldErrors.bio ? "profile-bio-error" : undefined}
        />
        {fieldErrors.bio ? (
          <p id="profile-bio-error" className="text-xs text-destructive">
            {fieldErrors.bio}
          </p>
        ) : null}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("اللغات")}</legend>
        <div className="flex flex-wrap gap-3">
          {languageOptions.map((language) => (
            <label
              key={language}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                name="languages"
                value={language}
                checked={values.languages.includes(language)}
                onChange={() => toggleLanguage(language)}
                className="size-4 accent-primary"
              />
              {t(language)}
            </label>
          ))}
        </div>
        {fieldErrors.languages ? (
          <p className="text-xs text-destructive">{fieldErrors.languages}</p>
        ) : null}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("نوع الجلسات")}</legend>
        <div className="flex flex-wrap gap-3">
          {SESSION_TYPE_OPTIONS.map((type) => (
            <label
              key={type}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                name="sessionTypes"
                value={type}
                checked={values.sessionTypes.includes(type)}
                onChange={() => toggleSessionType(type)}
                className="size-4 accent-primary"
              />
              {type === "in_person" ? t("حضوري") : t("عن بعد")}
            </label>
          ))}
        </div>
        {fieldErrors.sessionTypes ? (
          <p className="text-xs text-destructive">
            {fieldErrors.sessionTypes}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button type="submit" disabled={!dirty || isPending}>
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {t("حفظ التغييرات")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handleReset}
          disabled={!dirty || isPending}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          {t("إلغاء التغييرات")}
        </Button>
        {!dirty ? (
          <span className="text-xs text-muted-foreground">
            {t("لا توجد تغييرات غير محفوظة.")}
          </span>
        ) : null}
      </div>
    </form>
  );
}
