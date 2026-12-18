import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LabaPasti Workbench",
  description: "Analisis bisnis deterministik, rekonsiliasi dana, dan template kanvas dengan agen AI.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
