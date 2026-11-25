import "./globals.css";

import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Smart Appointments",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const content = await children;

  return (
    <html lang="en">
      <body>
        <h1>Smart Appointments</h1>
        {content}
      </body>
    </html>
  );
}
