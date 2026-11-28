"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";

import { setLocaleAction } from "@/app/_actions/locale";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LOCALES, localeLabel, type Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, t } = useI18n();
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function change(next: Locale) {
    if (next === locale || isPending) return;
    startTransition(async () => {
      await setLocaleAction(next);
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon" : "sm"}
          className={cn(!compact && "gap-1.5")}
          aria-label={t("اللغة")}
          disabled={isPending}
        >
          <Languages className="size-4" />
          {compact ? (
            <span className="text-[10px] font-bold uppercase">{locale}</span>
          ) : (
            <span className="text-xs font-semibold">{localeLabel(locale)}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        {LOCALES.map((item) => (
          <DropdownMenuItem
            key={item}
            onSelect={() => change(item)}
            className={cn(
              "cursor-pointer justify-between",
              item === locale && "bg-muted font-semibold",
            )}
          >
            <span>{localeLabel(item)}</span>
            <span className="text-[10px] uppercase text-muted-foreground">
              {item}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
