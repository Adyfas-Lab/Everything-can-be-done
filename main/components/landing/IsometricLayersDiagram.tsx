interface IsometricLayersDiagramProps {
  activeLayer?: 1 | 2 | 3;
}

export function IsometricLayersDiagram({
  activeLayer = 2,
}: IsometricLayersDiagramProps) {
  const topActive = activeLayer === 1;
  const midActive = activeLayer === 2;
  const botActive = activeLayer === 3;

  return (
    <div
      aria-hidden="true"
      className="mx-auto flex items-center justify-center py-4 lg:py-0"
    >
      <svg
        viewBox="0 0 220 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-auto w-42.5 sm:w-49"
      >
        <line
          x1="110"
          y1="96"
          x2="110"
          y2="132"
          stroke={topActive || midActive ? "#93C5FD" : "#CBD5E1"}
          strokeWidth="1.4"
          strokeDasharray="3 3"
        />
        <line
          x1="110"
          y1="208"
          x2="110"
          y2="244"
          stroke={midActive || botActive ? "#93C5FD" : "#CBD5E1"}
          strokeWidth="1.4"
          strokeDasharray="3 3"
        />

        {/* Layer 1: Pertanyaan & Data */}
        <g
          transform={topActive ? "translate(0, 1)" : "translate(0, 6)"}
          className="transition-transform duration-300"
        >
          <polygon
            points="110,16 174,48 110,80 46,48"
            fill={topActive ? "#EFF6FF" : "#FFFFFF"}
            stroke={topActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={topActive ? "1.6" : "1.2"}
          />
          <polygon
            points="46,48 110,80 110,104 46,72"
            fill={topActive ? "#DBEAFE" : "#F1F5F9"}
            stroke={topActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={topActive ? "1.5" : "1.2"}
          />
          <polygon
            points="174,48 110,80 110,104 174,72"
            fill={topActive ? "#BFDBFE" : "#E2E8F0"}
            stroke={topActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={topActive ? "1.5" : "1.2"}
          />
          <ellipse
            cx="110"
            cy="48"
            rx="22"
            ry="12"
            fill={topActive ? "#FFFFFF" : "#F8FAFC"}
            stroke={topActive ? "#93C5FD" : "#CBD5E1"}
            strokeWidth="1"
          />
          <line
            x1="100"
            y1="45"
            x2="120"
            y2="45"
            stroke={topActive ? "#4285F4" : "#64748B"}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <line
            x1="103"
            y1="51"
            x2="117"
            y2="51"
            stroke={topActive ? "#60A5FA" : "#94A3B8"}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>

        {/* Layer 2: Periksa & Hitung */}
        <g
          transform={midActive ? "translate(0, 113)" : "translate(0, 118)"}
          className="transition-transform duration-300"
        >
          <polygon
            points="110,16 174,48 110,80 46,48"
            fill={midActive ? "#EFF6FF" : "#FFFFFF"}
            stroke={midActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={midActive ? "1.6" : "1.2"}
          />
          <polygon
            points="46,48 110,80 110,104 46,72"
            fill={midActive ? "#DBEAFE" : "#F1F5F9"}
            stroke={midActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={midActive ? "1.5" : "1.2"}
          />
          <polygon
            points="174,48 110,80 110,104 174,72"
            fill={midActive ? "#BFDBFE" : "#E2E8F0"}
            stroke={midActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={midActive ? "1.5" : "1.2"}
          />
          <ellipse
            cx="110"
            cy="48"
            rx="22"
            ry="12"
            fill={midActive ? "#FFFFFF" : "#F8FAFC"}
            stroke={midActive ? "#93C5FD" : "#CBD5E1"}
            strokeWidth="1"
          />
          <path
            d="M103 48L108 52.5L118 44"
            stroke={midActive ? "#4285F4" : "#64748B"}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* Layer 3: Kanvas & Perbarui Analisis */}
        <g
          transform={botActive ? "translate(0, 225)" : "translate(0, 230)"}
          className="transition-transform duration-300"
        >
          <polygon
            points="110,16 174,48 110,80 46,48"
            fill={botActive ? "#EFF6FF" : "#FFFFFF"}
            stroke={botActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={botActive ? "1.6" : "1.2"}
          />
          <polygon
            points="46,48 110,80 110,104 46,72"
            fill={botActive ? "#DBEAFE" : "#F1F5F9"}
            stroke={botActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={botActive ? "1.5" : "1.2"}
          />
          <polygon
            points="174,48 110,80 110,104 174,72"
            fill={botActive ? "#BFDBFE" : "#E2E8F0"}
            stroke={botActive ? "#4285F4" : "#94A3B8"}
            strokeWidth={botActive ? "1.5" : "1.2"}
          />
          <ellipse
            cx="110"
            cy="48"
            rx="22"
            ry="12"
            fill={botActive ? "#FFFFFF" : "#F8FAFC"}
            stroke={botActive ? "#93C5FD" : "#CBD5E1"}
            strokeWidth="1"
          />
          <path
            d="M99 52L106 46L112 49L121 43"
            stroke={botActive ? "#4285F4" : "#475569"}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}
