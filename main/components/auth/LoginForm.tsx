
"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { loginAction } from "@/app/auth/actions";
import { APP_NAME } from "@/lib/brand";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";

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
      imageAlt="Login illustration"
    >
      <div className="w-full">
        <div className="mb-8">
          <p className="mb-3 text-sm font-semibold tracking-tight text-gray-900">
            {APP_NAME}
          </p>

          <h1 className="text-[28px] font-semibold tracking-tight text-gray-900">
            Welcome Back
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            Sign in to continue to your personal workspace.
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

        <GoogleAuthButton />

        <div className="my-6 flex items-center gap-4">
          <div className="h-px flex-1 bg-[#E5E7EB]" />
          <span className="text-xs font-medium text-gray-400">OR</span>
          <div className="h-px flex-1 bg-[#E5E7EB]" />
        </div>

        <form action={formAction} noValidate className="space-y-5">
          <input type="hidden" name="next" value={nextPath} />

          <div>
            <label
              htmlFor="login-email"
              className="mb-2 block text-[13px] font-medium text-gray-700"
            >
              Email Address
            </label>

            <input
              id="login-email"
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
              htmlFor="password"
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

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 flex h-[46px] w-full items-center justify-center rounded-[10px] bg-gray-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="mt-7 text-center text-[13px] text-gray-500">
          Don&apos;t have an account?{" "}
          <Link
            href={registerHref}
            className="font-semibold text-gray-900 hover:underline"
          >
            Create Account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
