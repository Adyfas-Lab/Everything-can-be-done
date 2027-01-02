import { io } from "next/cache";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ownerSession } from "@/lib/auth/owner";
import { logoutAction } from "../actions";
import { Form } from "./Form";

async function Challenge() {
  await io();
  const session = await ownerSession();
  if (session.status === "unauthenticated") redirect("/auth/login?next=/admin");
  if (session.status === "not_admin") notFound();
  if (session.status === "ready") redirect("/admin");
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <section className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-xl font-semibold">Verifikasi admin Athena</h1>
        {session.status === "expired" ? (
          <p>Sesi admin berakhir. Keluar lalu masuk kembali.</p>
        ) : (
          <Form registered={!!session.factor} />
        )}
        <form action={logoutAction}>
          <button className="w-full text-sm text-slate-600">Keluar</button>
        </form>
      </section>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Memeriksa sesi…</p>}>
      <Challenge />
    </Suspense>
  );
}
