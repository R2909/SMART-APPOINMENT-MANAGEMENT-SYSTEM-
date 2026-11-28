"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <AlertTriangle className="size-8" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-bold">{t("حدث خطأ غير متوقع")}</h1>
      <p className="mt-2 max-w-md text-sm leading-7 text-muted-foreground">
        {t(
          "نعتذر عن ذلك. جرّب إعادة المحاولة، وإذا استمرت المشكلة تواصل مع فريق الرعاية.",
        )}
      </p>
      <Button onClick={reset} className="mt-6">
        <RotateCcw className="size-4" />
        {t("إعادة المحاولة")}
      </Button>
    </div>
  );
}
