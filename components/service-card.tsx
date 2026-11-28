import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function ServiceCard({
  title,
  description,
  duration,
  icon: Icon,
  href = "/book",
  className,
}: {
  title: string;
  description: string;
  duration?: string;
  icon: LucideIcon;
  href?: string;
  className?: string;
}) {
  return (
    <Link href={href} className="group block h-full">
      <Card
        className={cn(
          "h-full transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md",
          className,
        )}
      >
        <CardContent className="flex h-full flex-col gap-3 pt-4">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-bold">{title}</h3>
            <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">
              {description}
            </p>
          </div>
          {duration ? (
            <span className="mt-auto text-[11px] font-medium text-muted-foreground">
              {duration}
            </span>
          ) : null}
        </CardContent>
      </Card>
    </Link>
  );
}
