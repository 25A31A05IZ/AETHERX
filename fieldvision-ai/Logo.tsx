interface LogoProps {
  inverted?: boolean;
  compact?: boolean;
}

export function FieldVisionLogo({ inverted = false, compact = false }: LogoProps) {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={inverted ? '#1a4b32' : '#0e281b'}
        />
        {/* Field grid corners */}
        <path
          d="M7 11.5V8.5C7 7.67157 7.67157 7 8.5 7H11.5M20.5 7H23.5C24.3284 7 25 7.67157 25 8.5V11.5M25 20.5V23.5C25 24.3284 24.3284 25 23.5 25H20.5M11.5 25H8.5C7.67157 25 7 24.3284 7 23.5V20.5"
          stroke={inverted ? '#86efac' : '#4ade80'}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Stylized crop leaf */}
        <path
          d="M11 21C11 14.5 15.5 11 21 11C21 16.5 17.5 21 11 21Z"
          fill={inverted ? '#dcfce7' : '#86efac'}
        />
        <path
          d="M11 21L17.5 14.5"
          stroke={inverted ? '#0e281b' : '#14532d'}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <span
          className={`font-display text-[17px] font-semibold tracking-tight whitespace-nowrap shrink-0 ${
            inverted ? 'text-[#f3f8f4]' : 'text-[#0e281b]'
          }`}
        >
          FieldVision AI
        </span>
      )}
    </div>
  );
}
