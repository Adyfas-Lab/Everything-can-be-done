import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function SparkleIcon(props: IconProps) {
    return (
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
            <path d="M10 1.75a.75.75 0 0 1 .72.54l1.3 4.49 4.49 1.3a.75.75 0 0 1 0 1.44l-4.49 1.3-1.3 4.49a.75.75 0 0 1-1.44 0l-1.3-4.49-4.49-1.3a.75.75 0 0 1 0-1.44l4.49-1.3 1.3-4.49A.75.75 0 0 1 10 1.75Z" />
        </svg>
    );
}

export function PlusIcon(props: IconProps) {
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
            <path d="M10 4.5v11M4.5 10h11" />
        </svg>
    );
}

export function ChevronDownIcon(props: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            <path d="m5.5 7.75 4.5 4.5 4.5-4.5" />
        </svg>
    );
}

export function SidebarCollapseIcon(props: IconProps) {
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
            <rect x="3" y="4" width="14" height="12" rx="2.5" />
            <path d="M8 4v12" />
        </svg>
    );
}

export function MenuIcon(props: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
            {...props}
        >
            <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
        </svg>
    );
}

export function SendArrowIcon(props: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            <path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" />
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

export function BoltIcon(props: IconProps) {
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
            <path d="M11 2.75 4.75 11H10l-1 6.25L15.25 9H10l1-6.25Z" />
        </svg>
    );
}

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

export function CheckIcon(props: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            <path d="m4.75 10.25 3.5 3.5 7-7.5" />
        </svg>
    );
}

export function TrashIcon(props: IconProps) {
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
            <path d="M4.5 5.75h11M8 3.5h4M6.25 5.75l.6 10a1 1 0 0 0 1 .95h4.3a1 1 0 0 0 1-.95l.6-10" />
        </svg>
    );
}
