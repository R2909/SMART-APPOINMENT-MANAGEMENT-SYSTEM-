"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarRange, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";

export default function DoctorError({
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
    <Card>
      <CardContent className="flex flex-col items-center py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-xl font-bold">{t("تعذّر تحميل مساحة الطبيب")}</h1>
        <p className="mt-2 max-w-sm text-sm leading-7 text-muted-foreground">
          {t("جرّب تحديث الصفحة. لم يتم تغيير أي موعد أو جدول.")}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button onClick={reset}>
            <RotateCcw className="size-4" aria-hidden="true" />
            {t("إعادة المحاولة")}
          </Button>
          <Button asChild variant="outline">
            <Link href="/doctor/schedule">
              <CalendarRange className="size-4" aria-hidden="true" />
              {t("أوقات العمل")}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
