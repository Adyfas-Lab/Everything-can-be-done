import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { APP_NAME } from "@/lib/brand";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "Analisis bisnis deterministik, rekonsiliasi dana, dan template kanvas dengan agen AI.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${manrope.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
