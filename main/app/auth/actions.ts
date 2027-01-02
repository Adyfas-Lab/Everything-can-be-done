"use server";

import { getLimits } from "@/lib/db/repositories/limits";
import { allowAttempt, reserved } from "@/lib/auth/owner";
import { cookies, headers } from "next/headers";
import {
  buildOAuthCallbackUrl,
  resolveSiteOrigin,
  oauthNext,
  cookieOptions,
  OAUTH_NEXT_COOKIE,
} from "@/lib/auth/oauth";
import { isSupabaseConfigured, getSupabaseEnv } from "@/lib/supabase/env";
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
  if (reserved(parsed.data.email) && !(await allowAttempt("login")))
    return { error: "Terlalu banyak percobaan. Coba lagi dalam lima menit." };
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: "Email atau kata sandi tidak valid." };
  }

  if (data.user.app_metadata.athena_owner === true) redirect("/auth/admin-mfa");
  if ((await getLimits(data.user.id))?.isActive === false) {
    await supabase.auth.signOut({scope:"local"});
    return {error:"Akun dinonaktifkan. Hubungi administrator."};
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
  if (reserved(parsed.data.email))
    return { error: "Email ini tidak tersedia." };
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (
    error?.code === "user_already_exists" ||
    error?.code === "email_exists" ||
    (!error && !data.session && data.user?.identities?.length === 0)
  ) {
    return {
      error:
        "Email ini sudah terdaftar. Masuk dengan Google atau kata sandi yang Anda gunakan sebelumnya.",
    };
  }

  if (error) {
    return {
      error:
        "Pendaftaran tidak dapat diproses. Periksa kembali data atau gunakan email lain.",
    };
  }

  if (data.session && data.user && data.session.user.id === data.user.id) {
    try {
      await resolveAccountContext({
        id: data.user.id,
        email: data.user.email ?? parsed.data.email,
      });
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      return {
        error:
          "Akun berhasil dibuat, namun layanan database sedang tidak tersedia. Coba masuk beberapa saat lagi.",
      };
    }
    redirect(sanitizeNextPath(parsed.data.next));
  }

  if (!data.session && data.user) {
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

export async function googleAuthAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const unavailable = {
    error: "Login Google belum dikonfigurasi. Gunakan email dan kata sandi.",
  };
  if (!isSupabaseConfigured()) return unavailable;
  let destination: string;
  try {
    const redirectTo = buildOAuthCallbackUrl(
      resolveSiteOrigin(await headers()),
    );
    const { url, publishableKey } = getSupabaseEnv();
    const settings = await fetch(url + "/auth/v1/settings", {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!settings.ok || !(await settings.json()).external?.google)
      return unavailable;
    const client = await createClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error || !data.url) throw Error();
    (await cookies()).set(
      OAUTH_NEXT_COOKIE,
      oauthNext(String(formData.get("next") ?? "")),
      cookieOptions,
    );
    destination = data.url;
  } catch {
    return { error: "Masuk dengan Google gagal dimulai. Silakan coba lagi." };
  }
  redirect(destination);
}
