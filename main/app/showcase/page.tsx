import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { ShowcaseClient } from "@/components/showcase/ShowcaseClient";
import "@/app/workspace/workspace.css";
import "@/app/workspace/welcome.css";
import "@/app/workspace/welcome-ascii.css";
import "./showcase.css";

export const metadata: Metadata = {
  title: `Showcase UI — ${APP_NAME}`,
  description: `Galeri seluruh komponen antarmuka ${APP_NAME} untuk review visual dan iterasi desain.`,
  robots: { index: false, follow: false },
};

export default function ShowcasePage() {
  return <ShowcaseClient />;
}
