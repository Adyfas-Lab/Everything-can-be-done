import { Inter } from "next/font/google";
import type { ReactNode } from "react";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <div className={inter.variable}>{children}</div>;
}
