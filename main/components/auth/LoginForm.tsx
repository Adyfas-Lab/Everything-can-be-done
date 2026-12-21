"use client";

import { useActionState } from "react";
import Link from "next/link";
import { loginAction } from "@/app/auth/actions";
import { APP_NAME } from "@/lib/brand";

type LoginFormProps = {
  nextPath: string;
};

export function LoginForm({ nextPath }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const registerHref =
    nextPath && nextPath !== "/workspace"
      ? `/auth/register?next=${encodeURIComponent(nextPath)}`
      : "/auth/register";

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-[0_8px_28px_rgba(24,35,52,0.06)] sm:p-8">
        <div className="mb-6">
          <div className="text-sm font-semibold tracking-tight text-accent-hover">
            {APP_NAME}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Masuk ke {APP_NAME}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            Gunakan email dan kata sandi akun Anda untuk membuka ruang kerja
            analisis bisnis.
          </p>
        </div>

        {state?.error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {state.error}
          </div>
        )}

        <form action={formAction} noValidate className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-ink"
            >
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="email@contoh.id"
              aria-invalid={Boolean(state?.fieldErrors?.email)}
              aria-describedby={
                state?.fieldErrors?.email ? "login-email-error" : undefined
              }
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            {state?.fieldErrors?.email && (
              <p id="login-email-error" className="mt-1 text-xs text-danger">
                {state.fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-ink"
            >
              Kata sandi
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Minimal 8 karakter"
              aria-invalid={Boolean(state?.fieldErrors?.password)}
              aria-describedby={
                state?.fieldErrors?.password ? "login-password-error" : undefined
              }
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            {state?.fieldErrors?.password && (
              <p id="login-password-error" className="mt-1 text-xs text-danger">
                {state.fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-accent-hover px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1f56b8] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {isPending ? "Memproses..." : "Masuk"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-secondary">
          Belum punya akun?{" "}
          <Link
            href={registerHref}
            className="font-medium text-accent-hover underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Daftar di sini
          </Link>
        </p>
      </div>
    </main>
  );
}
