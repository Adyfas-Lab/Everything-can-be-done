"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { sanitizeNextPath } from "@/lib/auth/safe-next";
import { resolveAccountContext } from "@/lib/db/services/account";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
} | null;

const LoginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(8, "Kata sandi minimal 8 karakter."),
  next: z.string().optional(),
});

const RegisterSchema = z
  .object({
    email: z.string().trim().email("Masukkan alamat email yang valid."),
    password: z.string().min(8, "Kata sandi minimal 8 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
    next: z.string().optional(),
  })
  .refine((val) => val.password === val.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak cocok.",
  });

function collectFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export async function loginAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = LoginSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    next: String(formData.get("next") ?? ""),
  });

  if (!parsed.success) {
    return {
      error: "Periksa kembali email dan kata sandi Anda.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: "Email atau kata sandi tidak valid." };
  }

  redirect(sanitizeNextPath(parsed.data.next));
}

export async function registerAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = RegisterSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
    next: String(formData.get("next") ?? ""),
  });

  if (!parsed.success) {
    return {
      error: "Periksa kembali data pendaftaran Anda.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      error:
        "Pendaftaran tidak dapat diproses. Periksa kembali data atau gunakan email lain.",
    };
  }

  if (data.session && data.user) {
    try {
      await resolveAccountContext({
        id: data.user.id,
        email: data.user.email ?? parsed.data.email,
      });
    } catch {
      return {
        error:
          "Akun berhasil dibuat, namun layanan database sedang tidak tersedia. Coba masuk beberapa saat lagi.",
      };
    }
    redirect(sanitizeNextPath(parsed.data.next));
  }

  if (data.user) {
    return {
      message:
        "Pendaftaran berhasil. Cek email untuk verifikasi akun sebelum masuk.",
    };
  }

  return {
    error: "Pendaftaran tidak dapat diproses saat ini. Silakan coba lagi.",
  };
}

export async function logoutAction(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/auth/login");
}
