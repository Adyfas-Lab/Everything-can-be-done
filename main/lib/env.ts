import { z } from "zod";

const PublicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
});

const ServerEnvSchema = z.object({
  DATABASE_URL: z.string().url().optional(),
  DIRECT_URL: z.string().url().optional(),
  CHECKPOINTER_DATABASE_URL: z.string().url().optional(),
  DATABASE_CA_CERT: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  DEEPSEEK_API_KEY: z.string().min(1).optional(),
  DEEPSEEK_MODEL: z.string().min(1).default("deepseek-chat"),
  DEEPSEEK_BASE_URL: z.string().url().default("https://api.deepseek.com"),
  STT_ALLOW_PRIVATE_HOSTS: z.string().optional(),
  ATHENA_LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

function formatZodIssues(error: z.ZodError): string {
  // Report only variable names and issue messages, never raw secret values.
  return error.issues
    .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("; ");
}

function emptyToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function getPublicEnv(): { url: string; publishableKey: string } {
  const parsed = PublicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: emptyToUndefined(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: emptyToUndefined(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: emptyToUndefined(
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  });

  if (!parsed.success) {
    throw new Error(`Invalid public env: ${formatZodIssues(parsed.error)}`);
  }

  const publishableKey =
    parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    parsed.data.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!publishableKey) {
    throw new Error(
      "Missing env: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)",
    );
  }

  return {
    url: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey,
  };
}

export function getServerEnv() {
  const parsed = ServerEnvSchema.safeParse({
    DATABASE_URL: emptyToUndefined(process.env.DATABASE_URL),
    DIRECT_URL: emptyToUndefined(process.env.DIRECT_URL),
    CHECKPOINTER_DATABASE_URL: emptyToUndefined(
      process.env.CHECKPOINTER_DATABASE_URL,
    ),
    DATABASE_CA_CERT: emptyToUndefined(process.env.DATABASE_CA_CERT),
    SUPABASE_SERVICE_ROLE_KEY: emptyToUndefined(
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    ),
    DEEPSEEK_API_KEY: emptyToUndefined(process.env.DEEPSEEK_API_KEY),
    DEEPSEEK_MODEL: emptyToUndefined(process.env.DEEPSEEK_MODEL),
    DEEPSEEK_BASE_URL: emptyToUndefined(process.env.DEEPSEEK_BASE_URL),
    STT_ALLOW_PRIVATE_HOSTS: emptyToUndefined(
      process.env.STT_ALLOW_PRIVATE_HOSTS,
    ),
    ATHENA_LOG_LEVEL: emptyToUndefined(process.env.ATHENA_LOG_LEVEL),
  });

  if (!parsed.success) {
    throw new Error(`Invalid server env: ${formatZodIssues(parsed.error)}`);
  }

  return parsed.data;
}

export function hasDatabaseUrl(): boolean {
  return Boolean(emptyToUndefined(process.env.DATABASE_URL));
}

export function getDatabaseUrl(): string {
  const parsed = z
    .string({ error: "DATABASE_URL is required" })
    .url("DATABASE_URL must be a valid connection URL")
    .safeParse(emptyToUndefined(process.env.DATABASE_URL));

  if (!parsed.success) {
    throw new Error(
      `Invalid env: DATABASE_URL (${parsed.error.issues[0]?.message ?? "invalid"})`,
    );
  }

  return parsed.data;
}
