
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";

const registerSchema = z.object({
  username: z.string().trim().min(3, "Username minimal 3 karakter"),
  email: z.email("Masukkan email yang valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
  agreeToTerms: z.boolean().refine(Boolean, {
    message: "Kamu harus menyetujui terms of service",
  }),
});

type RegisterForm = {
  username: string;
  email: string;
  password: string;
  agreeToTerms: boolean;
};

export default function RegisterPage() {
  const [form, setForm] = useState<RegisterForm>({
    username: "",
    email: "",
    password: "",
    agreeToTerms: false,
  });

  const [errors, setErrors] = useState<
    Partial<Record<keyof RegisterForm, string>>
  >({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  function updateField<K extends keyof RegisterForm>(
    field: K,
    value: RegisterForm[K]
  ) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = registerSchema.safeParse(form);

    if (!result.success) {
      const nextErrors: Partial<
        Record<keyof RegisterForm, string>
      > = {};

      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as keyof RegisterForm;
        if (!nextErrors[field]) {
          nextErrors[field] = issue.message;
        }
      });

      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setMessage(
      "Form berhasil divalidasi. Integrasi pembuatan akun belum tersedia."
    );
  }

  return (
    <AuthLayout
      image="/images/auth/register.webp"
      imageAlt="The Caryatids of the Erechtheion in Athens"
    >
      <div className="w-full">
        <header className="mb-7 text-center">
          <h1 className="text-[23px] font-semibold tracking-tight text-black">
            Welcome, sir.
          </h1>
          <p className="mt-1 text-[11px] text-gray-400">
            Are you ready to see wisdom?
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
            <label htmlFor="username" className="mb-1.5 block text-[11px] font-medium text-gray-900">
              Username <span className="text-red-500">*</span>
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="Enter your username"
              value={form.username}
              onChange={(e) => updateField("username", e.target.value)}
              className={`h-[38px] w-full rounded-[9px] border bg-[#F9FAFB] px-3 text-[12px] outline-none transition focus:border-gray-400 focus:ring-2 focus:ring-gray-100 ${
                errors.username ? "border-red-400" : "border-[#E5E7EB]"
              }`}
            />
            {errors.username && (
              <p className="mt-1 text-[10px] text-red-500">{errors.username}</p>
            )}
          </div>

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
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              className={`h-[38px] w-full rounded-[9px] border bg-[#F9FAFB] px-3 text-[12px] outline-none transition focus:border-gray-400 focus:ring-2 focus:ring-gray-100 ${
                errors.email ? "border-red-400" : "border-[#E5E7EB]"
              }`}
            />
            {errors.email && (
              <p className="mt-1 text-[10px] text-red-500">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-[11px] font-medium text-gray-900">
              Password <span className="text-red-500">*</span>
            </label>
            <PasswordInput
              name="new-password"
              value={form.password}
              onChange={(value) => updateField("password", value)}
              placeholder="Enter your password"
              hasError={!!errors.password}
            />
            {errors.password && (
              <p className="mt-1 text-[10px] text-red-500">{errors.password}</p>
            )}
          </div>

          <div>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={form.agreeToTerms}
                onChange={(e) => updateField("agreeToTerms", e.target.checked)}
                className="mt-[2px] h-3 w-3 accent-black"
              />
              <span className="text-[9px] text-gray-700">
                I agree to the{" "}
                <a href="#terms" onClick={(e) => e.preventDefault()} className="underline underline-offset-2">
                  terms of service
                </a>
              </span>
            </label>
            {errors.agreeToTerms && (
              <p className="mt-1 text-[10px] text-red-500">{errors.agreeToTerms}</p>
            )}
          </div>

          {message && (
            <p role="status" className="text-center text-[11px] text-gray-500">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-[38px] w-full items-center justify-center gap-2 rounded-[9px] bg-black text-[13px] font-medium text-white transition hover:bg-gray-800 disabled:opacity-60"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : "Sign up"}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-gray-800">
          Already have an account?{" "}
          <Link href="/auth/login" className="font-semibold underline underline-offset-2">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
