"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  hasError?: boolean;
  required?: boolean;
  describedBy?: string;
}

export default function PasswordInput({
  id,
  name,
  value,
  onChange,
  autoComplete,
  placeholder = "Masukkan kata sandi",
  hasError = false,
  required = false,
  describedBy,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        className={`h-[44px] w-full rounded-[10px] border bg-[#F9FAFB] px-3 pr-11 text-[13px] text-gray-900 transition-colors placeholder:text-[#5f6874] focus:border-[#2868D7] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2868D7] ${
          hasError ? "border-red-700" : "border-[#7d8794]"
        }`}
      />

      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={
          visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
        }
        aria-pressed={visible}
        className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#5f6874] transition-colors hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2868D7]"
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}
