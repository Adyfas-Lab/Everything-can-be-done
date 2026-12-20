import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function ActivityIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6.5V10l2.5 1.5" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
      {...props}
    >
      <path d="m5.5 5.5 9 9m0-9-9 9" />
    </svg>
  );
}

export function PaperclipIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M13.5 6.5 7.8 12.2a2 2 0 1 0 2.83 2.83l6.01-6.01a3.5 3.5 0 0 0-4.95-4.95L5.32 10.44a5 5 0 0 0 7.07 7.07l5.3-5.3" />
    </svg>
  );
}

export function FileSpreadsheetIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M6 2.75h5.5L15.25 6.5v10.75a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3.75a1 1 0 0 1 1-1Z" />
      <path d="M11.25 2.75V6.75h4" />
      <path d="M7.5 10.5h5M7.5 13.5h5" />
    </svg>
  );
}
