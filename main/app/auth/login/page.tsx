
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";

const loginSchema = z.object({
  email: z.email("Masukkan email yang valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = loginSchema.safeParse({ email, password });

    if (!result.success) {
      const nextErrors: { email?: string; password?: string } = {};

      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as "email" | "password";
        if (!nextErrors[field]) nextErrors[field] = issue.message;
      });

      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setMessage(
      "Form berhasil divalidasi. Login belum terhubung dengan authentication backend."
    );
  }

  return (
    <AuthLayout
      image="/images/auth/login.webp"
      imageAlt="The Parnassus fresco by Raphael"
    >
      <div className="w-full">
        <header className="mb-7 text-center">
          <h1 className="text-[23px] font-semibold tracking-tight text-black">
            Welcome back
          </h1>
          <p className="mt-1 text-[11px] text-gray-400">
            Rejoining eternity
          </p>
        </header>

        {/* Google UI - authentication not connected yet */}
        <button
          type="button"
          onClick={() =>
            setMessage("Google authentication belum diintegrasikan.")
          }
          className="mx-auto mb-6 flex h-10 w-14 items-center justify-center rounded-lg bg-white shadow-[0_2px_8px_rgba(0,0,0,0.07)] transition hover:bg-gray-50"
          aria-label="Continue with Google"
        >
          <span className="text-[21px] font-bold text-[#4285F4]">G</span>
        </button>

        <div className="mb-5 flex items-center gap-4">
          <div className="h-px flex-1 bg-gray-300" />
          <span className="text-[9px] font-medium text-gray-600">OR</span>
          <div className="h-px flex-1 bg-gray-300" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-[11px] font-medium text-gray-900">
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((previous) => ({ ...previous, email: undefined }));
                setMessage("");
              }}
              className={`h-[38px] w-full rounded-[9px] border bg-[#F9FAFB] px-3 text-[12px] outline-none transition focus:border-gray-400 focus:ring-2 focus:ring-gray-100 ${
                errors.email ? "border-red-400" : "border-[#E5E7EB]"
              }`}
            />
            {errors.email && (
              <p className="mt-1 text-[10px] text-red-500">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-[11px] font-medium text-gray-900">
              Password <span className="text-red-500">*</span>
            </label>
            <PasswordInput
              name="password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                setErrors((previous) => ({ ...previous, password: undefined }));
                setMessage("");
              }}
              placeholder="Enter your password"
              hasError={!!errors.password}
            />
            {errors.password && (
              <p className="mt-1 text-[10px] text-red-500">{errors.password}</p>
            )}
          </div>

          <div className="flex justify-end">
            <Link
              href="/auth/forgot-password"
              className="text-[10px] text-gray-600 underline underline-offset-2 hover:text-black"
            >
              Forgot password?
            </Link>
          </div>

          {message && (
            <p role="status" className="text-center text-[11px] text-gray-500">
              {message}
            </p>
          )}

          <button
            type="submit"
            className="flex h-[38px] w-full items-center justify-center rounded-[9px] bg-black text-[13px] font-medium text-white transition hover:bg-gray-800 active:scale-[0.99]"
          >
            Sign in
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-gray-800">
          New here?{" "}
          <Link
            href="/auth/register"
            className="font-semibold underline underline-offset-2 hover:text-gray-500"
          >
            Create Account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
