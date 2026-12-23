"use client";

import { useActionState } from "react";
import { Loader2, UserPlus } from "lucide-react";

import { registerAction, type AuthFormState } from "@/app/_actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/client";

const initialState: AuthFormState = {};

export function RegisterForm() {
  const { t, tError } = useI18n();
  const [state, formAction, pending] = useActionState(
    registerAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {tError(state.errorCode ?? "INTERNAL", state.error)}
            {state.retryAfterSeconds
              ? ` (${t("بعد {n} ثانية", { n: state.retryAfterSeconds })})`
              : ""}
          </AlertDescription>
        </Alert>
      ) : null}
      {state.success ? (
        <Alert role="status">
          <AlertDescription>{t(state.success)}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="name">{t("الاسم الكامل")}</Label>
        <Input
          id="name"
          name="name"
          autoComplete="name"
          placeholder={t("مثال: سارة أحمد")}
          required
          minLength={2}
          aria-invalid={Boolean(state.fieldErrors?.name)}
          aria-describedby={state.fieldErrors?.name ? "name-error" : undefined}
        />
        {state.fieldErrors?.name ? (
          <p id="name-error" className="text-xs text-destructive">
            {state.fieldErrors.name}
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{t("البريد الإلكتروني")}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          dir="ltr"
          required
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
        />
        {state.fieldErrors?.email ? (
          <p id="email-error" className="text-xs text-destructive">
            {state.fieldErrors.email}
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">{t("كلمة المرور")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder={t("6 أحرف على الأقل")}
          dir="ltr"
          required
          minLength={6}
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={
            state.fieldErrors?.password ? "password-error" : undefined
          }
        />
        {state.fieldErrors?.password ? (
          <p id="password-error" className="text-xs text-destructive">
            {state.fieldErrors.password}
          </p>
        ) : null}
      </div>
      <p className="text-xs leading-6 text-muted-foreground">
        {t(
          "لا نطلب تأكيد كلمة المرور عبر البريد. هذا حساب تجريبي ببيانات محلية، وليس حسابًا طبيًا حقيقيًا.",
        )}
      </p>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <UserPlus className="size-4" />
        )}
        {t("إنشاء الحساب")}
      </Button>
    </form>
  );
}
