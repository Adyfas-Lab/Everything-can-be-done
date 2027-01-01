"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { loginAction } from "@/app/auth/actions";
import { APP_NAME } from "@/lib/brand";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
// Login Google disembunyikan sementara sampai integrasi OAuth siap.
// import GoogleAuthButton from "@/components/auth/GoogleAuthButton";

type LoginFormProps = {
  nextPath: string;
};

export function LoginForm({ nextPath }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const [password, setPassword] = useState("");

  const registerHref =
    nextPath && nextPath !== "/workspace"
      ? `/auth/register?next=${encodeURIComponent(nextPath)}`
      : "/auth/register";

  return (
    <AuthLayout
      image="/images/auth/login.webp"
      imageAlt="Ilustrasi workspace analisis bisnis Athena"
    >
      <div className="w-full">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight text-gray-900">
            Masuk ke {APP_NAME}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            Gunakan email dan kata sandi akun Anda untuk membuka ruang kerja
            analisis bisnis.
          </p>
        </div>

        {state?.error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {state.error}
          </div>
        )}

        {/* Login Google disembunyikan dulu; komponen tetap disimpan. */}
        {/*
        <GoogleAuthButton />

        <div className="my-6 flex items-center gap-4">
          <div className="h-px flex-1 bg-[#E5E7EB]" />
          <span className="text-xs font-medium text-gray-400">OR</span>
          <div className="h-px flex-1 bg-[#E5E7EB]" />
        </div>
        */}

        <form action={formAction} noValidate className="space-y-5">
          <input type="hidden" name="next" value={nextPath} />

          <div>
            <label
              htmlFor="login-email"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Email
            </label>

            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="nama@usaha.id"
              aria-invalid={Boolean(state?.fieldErrors?.email) || undefined}
              aria-describedby={
                state?.fieldErrors?.email ? "login-email-error" : undefined
              }
              className={`h-[44px] w-full rounded-[10px] border bg-[#F9FAFB] px-3 text-[13px] text-gray-900 transition-colors placeholder:text-[#5f6874] focus:border-[#2868D7] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2868D7] ${
                state?.fieldErrors?.email
                  ? "border-red-700"
                  : "border-[#7d8794]"
              }`}
            />

            {state?.fieldErrors?.email && (
              <p
                id="login-email-error"
                className="mt-1 text-xs text-red-700"
              >
                {state.fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Kata sandi
            </label>

            <PasswordInput
              id="login-password"
              name="password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              hasError={Boolean(state?.fieldErrors?.password)}
              required
              describedBy={
                state?.fieldErrors?.password
                  ? "login-password-error"
                  : undefined
              }
            />

            {state?.fieldErrors?.password && (
              <p
                id="login-password-error"
                className="mt-1 text-xs text-red-700"
              >
                {state.fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 flex h-[46px] w-full items-center justify-center rounded-[10px] bg-[#2868D7] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1f56b8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2868D7] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Memproses..." : "Masuk"}
          </button>
        </form>

        <p className="mt-7 text-center text-[13px] text-gray-500">
          Belum punya akun?{" "}
          <Link
            href={registerHref}
            className="font-semibold text-[#2868D7] hover:underline"
          >
            Daftar Gratis
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
