"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction } from "@/app/auth/actions";
import { APP_NAME } from "@/lib/brand";

type RegisterFormProps = {
  nextPath: string;
};

export function RegisterForm({ nextPath }: RegisterFormProps) {
  const [state, formAction, isPending] = useActionState(registerAction, null);
  const loginHref =
    nextPath && nextPath !== "/workspace"
      ? `/auth/login?next=${encodeURIComponent(nextPath)}`
      : "/auth/login";

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-[0_8px_28px_rgba(24,35,52,0.06)] sm:p-8">
        <div className="mb-6">
          <div className="text-sm font-semibold tracking-tight text-accent-hover">
            {APP_NAME}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Buat Akun {APP_NAME}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            Setiap akun mendapatkan satu ruang kerja pribadi untuk menganalisis
            penjualan dan rekonsiliasi dana.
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

        {state?.message && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-positive/30 bg-positive-soft px-3.5 py-2.5 text-sm text-positive"
          >
            {state.message}
          </div>
        )}

        <form action={formAction} noValidate className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          <div>
            <label
              htmlFor="register-email"
              className="block text-sm font-medium text-ink"
            >
              Email
            </label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="email@contoh.id"
              aria-invalid={Boolean(state?.fieldErrors?.email)}
              aria-describedby={
                state?.fieldErrors?.email ? "register-email-error" : undefined
              }
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            {state?.fieldErrors?.email && (
              <p id="register-email-error" className="mt-1 text-xs text-danger">
                {state.fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-sm font-medium text-ink"
            >
              Kata sandi
            </label>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              placeholder="Minimal 8 karakter"
              aria-invalid={Boolean(state?.fieldErrors?.password)}
              aria-describedby={
                state?.fieldErrors?.password
                  ? "register-password-error"
                  : undefined
              }
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            {state?.fieldErrors?.password && (
              <p
                id="register-password-error"
                className="mt-1 text-xs text-danger"
              >
                {state.fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-confirm-password"
              className="block text-sm font-medium text-ink"
            >
              Konfirmasi kata sandi
            </label>
            <input
              id="register-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              placeholder="Ulangi kata sandi"
              aria-invalid={Boolean(state?.fieldErrors?.confirmPassword)}
              aria-describedby={
                state?.fieldErrors?.confirmPassword
                  ? "register-confirm-error"
                  : undefined
              }
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            {state?.fieldErrors?.confirmPassword && (
              <p
                id="register-confirm-error"
                className="mt-1 text-xs text-danger"
              >
                {state.fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-accent-hover px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1f56b8] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {isPending ? "Membuat akun..." : "Daftar"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-secondary">
          Sudah punya akun?{" "}
          <Link
            href={loginHref}
            className="font-medium text-accent-hover underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Masuk di sini
          </Link>
        </p>
      </div>
    </main>
  );
}
