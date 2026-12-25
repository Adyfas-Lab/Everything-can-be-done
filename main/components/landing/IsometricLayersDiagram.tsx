export function IsometricLayersDiagram() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex items-center justify-center py-4 lg:py-0"
    >
      <svg
        viewBox="0 0 220 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-auto w-[170px] sm:w-[196px]"
      >
        <line
          x1="110"
          y1="96"
          x2="110"
          y2="132"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
        <line
          x1="110"
          y1="208"
          x2="110"
          y2="244"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />

        {/* Layer 1: Input & Catatan */}
        <g transform="translate(0, 6)">
          <polygon
            points="110,16 174,48 110,80 46,48"
            fill="#FFFFFF"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <polygon
            points="46,48 110,80 110,104 46,72"
            fill="#F1F5F9"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <polygon
            points="174,48 110,80 110,104 174,72"
            fill="#E2E8F0"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="22"
            ry="12"
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          <line
            x1="100"
            y1="45"
            x2="120"
            y2="45"
            stroke="#64748B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="103"
            y1="51"
            x2="117"
            y2="51"
            stroke="#94A3B8"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>

        {/* Layer 2: Hitung & Verifikasi */}
        <g transform="translate(0, 118)">
          <polygon
            points="110,16 174,48 110,80 46,48"
            fill="#FFFFFF"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <polygon
            points="46,48 110,80 110,104 46,72"
            fill="#F1F5F9"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <polygon
            points="174,48 110,80 110,104 174,72"
            fill="#E2E8F0"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="22"
            ry="12"
            fill="#EFF6FF"
            stroke="#93C5FD"
            strokeWidth="1"
          />
          <path
            d="M103 48L108 52.5L118 44"
            stroke="#3E82F1"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* Layer 3: Laporan Siap Pakai */}
        <g transform="translate(0, 230)">
          <polygon
            points="110,16 174,48 110,80 46,48"
            fill="#FFFFFF"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <polygon
            points="46,48 110,80 110,104 46,72"
            fill="#F1F5F9"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <polygon
            points="174,48 110,80 110,104 174,72"
            fill="#E2E8F0"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="22"
            ry="12"
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          <path
            d="M99 52L106 46L112 49L121 43"
            stroke="#475569"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}
