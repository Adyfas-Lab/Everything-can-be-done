"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { registerAction } from "@/app/auth/actions";
import { APP_NAME } from "@/lib/brand";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
// Login Google disembunyikan sementara sampai integrasi OAuth siap.
// import GoogleAuthButton from "@/components/auth/GoogleAuthButton";

type RegisterFormProps = {
  nextPath: string;
};

export function RegisterForm({ nextPath }: RegisterFormProps) {
  const [state, formAction, isPending] = useActionState(registerAction, null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const loginHref =
    nextPath && nextPath !== "/workspace"
      ? `/auth/login?next=${encodeURIComponent(nextPath)}`
      : "/auth/login";

  return (
    <AuthLayout
      image="/images/auth/register.webp"
      imageAlt="Ilustrasi bergabung dengan workspace Athena"
    >
      <div className="w-full">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight text-gray-900">
            Buat Akun {APP_NAME}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            Daftar gratis untuk mulai mencatat, menganalisis, dan memahami
            bisnis Anda di satu workspace.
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

        {state?.message && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-700"
          >
            {state.message}
          </div>
        )}

        {/* Login Google disembunyikan dulu; komponen tetap disimpan. */}
        {/*
        <GoogleAuthButton nextPath={nextPath} />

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
              htmlFor="register-email"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Email
            </label>

            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="nama@usaha.id"
              aria-invalid={Boolean(state?.fieldErrors?.email) || undefined}
              aria-describedby={
                state?.fieldErrors?.email ? "register-email-error" : undefined
              }
              className={`h-[44px] w-full rounded-[10px] border bg-[#F9FAFB] px-3 text-[13px] text-gray-900 transition-colors placeholder:text-[#5f6874] focus:border-[#2868D7] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2868D7] ${
                state?.fieldErrors?.email
                  ? "border-red-700"
                  : "border-[#7d8794]"
              }`}
            />

            {state?.fieldErrors?.email && (
              <p
                id="register-email-error"
                className="mt-1 text-xs text-red-700"
              >
                {state.fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="new-password"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Kata sandi
            </label>

            <PasswordInput
              id="new-password"
              name="password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              hasError={Boolean(state?.fieldErrors?.password)}
              required
              describedBy={
                state?.fieldErrors?.password
                  ? "new-password-error"
                  : undefined
              }
            />

            {state?.fieldErrors?.password && (
              <p
                id="new-password-error"
                className="mt-1 text-xs text-red-700"
              >
                {state.fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Konfirmasi kata sandi
            </label>

            <PasswordInput
              id="confirmPassword"
              name="confirmPassword"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
              placeholder="Ulangi kata sandi"
              hasError={Boolean(state?.fieldErrors?.confirmPassword)}
              required
              describedBy={
                state?.fieldErrors?.confirmPassword
                  ? "confirmPassword-error"
                  : undefined
              }
            />

            {state?.fieldErrors?.confirmPassword && (
              <p
                id="confirmPassword-error"
                className="mt-1 text-xs text-red-700"
              >
                {state.fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 flex h-[46px] w-full items-center justify-center rounded-[10px] bg-[#2868D7] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1f56b8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2868D7] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Membuat akun..." : "Daftar Gratis"}
          </button>
        </form>

        <p className="mt-7 text-center text-[13px] text-gray-500">
          Sudah punya akun?{" "}
          <Link
            href={loginHref}
            className="font-semibold text-[#2868D7] hover:underline"
          >
            Masuk
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
