import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/red-hat-display";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReelStudio",
  description:
    "Write it, film it line by line, and download a finished, captioned reel. Free, in your browser, no account.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
