import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/admin";

export async function requireOwnerPage(path: string) {
  await io();
  const ctx = await getAdminContext();
  if (ctx.ok) return ctx.admin;
  if (ctx.reason === "mfa" || ctx.reason === "expired")
    redirect("/auth/admin-mfa");
  if (ctx.reason === "unauthenticated") redirect("/auth/login?next=" + path);
  notFound();
}
