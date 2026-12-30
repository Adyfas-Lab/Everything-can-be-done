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
        className={`h-[44px] w-full rounded-[10px] border bg-[#F9FAFB] px-3 pr-11 text-[13px] text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:border-[#4285F4] focus:ring-2 focus:ring-[#4285F4]/10 ${
          hasError ? "border-red-400" : "border-[#E5E7EB]"
        }`}
      />

      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={
          visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
        }
        aria-pressed={visible}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 transition-colors hover:text-gray-700"
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}
