"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { registerAction } from "@/app/auth/actions";
import { APP_NAME } from "@/lib/brand";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";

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
      imageAlt="Register illustration"
    >
      <div className="w-full">
        <div className="mb-8">
          <p className="mb-3 text-sm font-semibold tracking-tight text-gray-900">
            {APP_NAME}
          </p>

          <h1 className="text-[28px] font-semibold tracking-tight text-gray-900">
            Create Account
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            Create your account to get started with your personal workspace.
          </p>
        </div>

        {state?.error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-600"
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

<GoogleAuthButton nextPath={nextPath} />

<div className="my-6 flex items-center gap-4">
  <div className="h-px flex-1 bg-[#E5E7EB]" />
  <span className="text-xs font-medium text-gray-400">OR</span>
  <div className="h-px flex-1 bg-[#E5E7EB]" />
</div>

        <form action={formAction} noValidate className="space-y-5">
          <input type="hidden" name="next" value={nextPath} />

          <div>
            <label
              htmlFor="register-email"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Email Address
            </label>

            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="Enter your email"
              aria-invalid={Boolean(state?.fieldErrors?.email)}
              className={`h-[44px] w-full rounded-[10px] border bg-[#F9FAFB] px-3 text-[13px] text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:border-gray-400 focus:ring-2 focus:ring-gray-100 ${
                state?.fieldErrors?.email
                  ? "border-red-400"
                  : "border-[#E5E7EB]"
              }`}
            />

            {state?.fieldErrors?.email && (
              <p className="mt-1 text-xs text-red-500">
                {state.fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="new-password"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Password
            </label>

            <PasswordInput
              name="password"
              value={password}
              onChange={setPassword}
              placeholder="Enter your password"
              hasError={Boolean(state?.fieldErrors?.password)}
            />

            {state?.fieldErrors?.password && (
              <p className="mt-1 text-xs text-red-500">
                {state.fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Confirm Password
            </label>

            <PasswordInput
              name="confirmPassword"
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Confirm your password"
              hasError={Boolean(state?.fieldErrors?.confirmPassword)}
            />

            {state?.fieldErrors?.confirmPassword && (
              <p className="mt-1 text-xs text-red-500">
                {state.fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 flex h-[46px] w-full items-center justify-center rounded-[10px] bg-gray-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-7 text-center text-[13px] text-gray-500">
          Already have an account?{" "}
          <Link
            href={loginHref}
            className="font-semibold text-gray-900 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}