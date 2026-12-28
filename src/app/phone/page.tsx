import type { Metadata } from "next";
import { Phone } from "@/ui/phone";

export const metadata: Metadata = { title: "Camera · ReelStudio", robots: { index: false } };

export default function Page() {
  return <Phone />;
}
