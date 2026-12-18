import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "سكينة — حجز مواعيد الصحة النفسية",
    short_name: "سكينة",
    description:
      "منصة هادئة وآمنة لحجز مواعيد الرعاية النفسية ومتابعتها.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f766e",
    lang: "ar",
    dir: "rtl",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
