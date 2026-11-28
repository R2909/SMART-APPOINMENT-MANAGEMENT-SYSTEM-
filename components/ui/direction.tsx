"use client";

import { DirectionProvider as RadixDirectionProvider } from "@radix-ui/react-direction";
import type { ReactNode } from "react";

export function DirectionProvider({
  children,
  direction = "rtl",
}: {
  children: ReactNode;
  direction?: "ltr" | "rtl";
}) {
  return (
    <RadixDirectionProvider dir={direction}>{children}</RadixDirectionProvider>
  );
}
