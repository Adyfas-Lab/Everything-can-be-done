"use client";
import { useActionState } from "react";
import { googleAuthAction } from "@/app/auth/actions";

export default function GoogleAuthButton({
  nextPath,
  ariaLabel,
}: {
  nextPath: string;
  ariaLabel: string;
}) {
  const [state, action, pending] = useActionState(googleAuthAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="next" value={nextPath} />
      <button
        type="submit"
        aria-label={ariaLabel}
        disabled={pending}
        aria-busy={pending}
        className="flex h-[46px] w-full items-center justify-center gap-3 rounded-[10px] border border-[#E5E7EB] bg-white text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-70"
      >
        <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]">
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
            transform="translate(0 4)"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.94 46.98 31.7 46.98 24.55Z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.95 23.95 0 0 0 0 21.56l7.98-6.19Z"
            transform="translate(0 4)"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
          />
        </svg>

        {pending ? "Mengarahkan…" : "Google"}
      </button>
      {state?.error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
