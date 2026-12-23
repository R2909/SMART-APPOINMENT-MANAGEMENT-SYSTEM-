"use client";

import { useActionState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, Loader2 } from "lucide-react";

import {
  confirmPasswordResetAction,
  type AuthFormState,
} from "@/app/_actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/client";

const initialState: AuthFormState = {};

export function ResetConfirmForm({
  token,
  initialError,
}: {
  token?: string;
  initialError?: string;
}) {
  const { t, tError } = useI18n();
  const [state, formAction, pending] = useActionState(
    confirmPasswordResetAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {token ? <input type="hidden" name="token" value={token} /> : null}
      {initialError && !state.error && !state.success ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(initialError)}</AlertDescription>
        </Alert>
      ) : null}
      {state.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {tError(state.errorCode ?? "INTERNAL", state.error)}
          </AlertDescription>
        </Alert>
      ) : null}
      {state.success ? (
        <Alert role="status">
          <CheckCircle2 aria-hidden="true" />
          <AlertDescription className="space-y-2">
            <p>{t(state.success)}</p>
            <Link
              href="/login"
              className="text-xs font-semibold text-primary underline"
            >
              {t("العودة لتسجيل الدخول")}
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="new-password">{t("كلمة المرور الجديدة")}</Label>
        <Input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder={t("6 أحرف على الأقل")}
          dir="ltr"
          required
          minLength={6}
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={
            state.fieldErrors?.password ? "new-password-error" : undefined
          }
        />
        {state.fieldErrors?.password ? (
          <p id="new-password-error" className="text-xs text-destructive">
            {state.fieldErrors.password}
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">{t("تأكيد كلمة المرور")}</Label>
        <Input
          id="confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          dir="ltr"
          required
          aria-invalid={Boolean(state.fieldErrors?.confirmPassword)}
          aria-describedby={
            state.fieldErrors?.confirmPassword
              ? "confirm-password-error"
              : undefined
          }
        />
        {state.fieldErrors?.confirmPassword ? (
          <p id="confirm-password-error" className="text-xs text-destructive">
            {state.fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <KeyRound className="size-4" aria-hidden="true" />
        )}
        {t("تعيين كلمة المرور")}
      </Button>
    </form>
  );
}
