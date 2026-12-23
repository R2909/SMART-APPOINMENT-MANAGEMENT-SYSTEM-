"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2, MailCheck } from "lucide-react";

import {
  requestPasswordResetAction,
  type AuthFormState,
} from "@/app/_actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/client";

const initialState: AuthFormState = {};

export function ResetRequestForm() {
  const { t, tError } = useI18n();
  const [state, formAction, pending] = useActionState(
    requestPasswordResetAction,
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
          <MailCheck aria-hidden="true" />
          <AlertDescription className="space-y-2">
            <p>{t(state.success)}</p>
            {state.devResetUrl ? (
              <p className="text-xs">
                <Link
                  href={state.devResetUrl}
                  className="font-semibold text-primary underline"
                >
                  {t("رابط إعادة التعيين (تطوير فقط)")}
                </Link>
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="reset-email">{t("البريد الإلكتروني")}</Label>
        <Input
          id="reset-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          dir="ltr"
          required
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={
            state.fieldErrors?.email ? "reset-email-error" : undefined
          }
        />
        {state.fieldErrors?.email ? (
          <p id="reset-email-error" className="text-xs text-destructive">
            {state.fieldErrors.email}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <MailCheck className="size-4" aria-hidden="true" />
        )}
        {t("إرسال رابط الاستعادة")}
      </Button>
    </form>
  );
}
