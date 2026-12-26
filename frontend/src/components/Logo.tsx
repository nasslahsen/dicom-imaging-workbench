import { APP_NAME } from '@/brand'

/**
 * Logo: a ring mark (square SVG) and an HTML wordmark.
 * The ring is a 10-segment spectrum, one full hue revolution from rose to violet.
 */

interface LogoProps {
  iconSize?: string
  textSize?: string
  className?: string
  hideText?: boolean
}

export function Logo({
  iconSize = 'h-9',
  textSize = 'text-xl',
  className = '',
  hideText = false,
}: LogoProps) {
  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <LogoMark className={`${iconSize} w-auto flex-shrink-0`} />
      {!hideText && <LogoWordmark className={textSize} />}
    </div>
  )
}

/**
 * 10-segment donut ring: one full spectrum revolution, rose to violet.
 * R_outer=22, R_inner=9, center=(26,26), segments 36° each.
 */
function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 52 52"
      className={className}
      aria-hidden="true"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Rose */}
      <path
        d="M 26.38 4.00 A 22 22 0 0 1 38.62 7.98 L 31.16 18.63 A 9 9 0 0 0 26.16 17.00 Z"
        fill="#FF5AA8"
      />
      {/* Coral */}
      <path
        d="M 39.24 8.43 A 22 22 0 0 1 46.80 18.84 L 34.51 23.07 A 9 9 0 0 0 31.42 18.81 Z"
        fill="#FF6A5C"
      />
      {/* Peach */}
      <path
        d="M 47.04 19.57 A 22 22 0 0 1 47.04 32.43 L 34.61 28.63 A 9 9 0 0 0 34.61 23.37 Z"
        fill="#FF9A2B"
      />
      {/* Amber */}
      <path
        d="M 46.80 33.16 A 22 22 0 0 1 39.24 43.57 L 31.42 33.19 A 9 9 0 0 0 34.51 28.93 Z"
        fill="#FFC72B"
      />
      {/* Lime */}
      <path
        d="M 38.62 44.02 A 22 22 0 0 1 26.38 48.00 L 26.16 35.00 A 9 9 0 0 0 31.16 33.37 Z"
        fill="#A6D83A"
      />
      {/* Sage */}
      <path
        d="M 25.62 48.00 A 22 22 0 0 1 13.38 44.02 L 20.84 33.37 A 9 9 0 0 0 25.84 35.00 Z"
        fill="#3ED06B"
      />
      {/* Teal */}
      <path
        d="M 12.76 43.57 A 22 22 0 0 1 5.20 33.16 L 17.49 28.93 A 9 9 0 0 0 20.58 33.19 Z"
        fill="#25D6C2"
      />
      {/* Sky */}
      <path
        d="M 4.96 32.43 A 22 22 0 0 1 4.96 19.57 L 17.39 23.37 A 9 9 0 0 0 17.39 28.63 Z"
        fill="#35B7FF"
      />
      {/* Indigo */}
      <path
        d="M 5.20 18.84 A 22 22 0 0 1 12.76 8.43 L 20.58 18.81 A 9 9 0 0 0 17.49 23.07 Z"
        fill="#5B7BFF"
      />
      {/* Violet */}
      <path
        d="M 13.38 7.98 A 22 22 0 0 1 25.62 4.00 L 25.84 17.00 A 9 9 0 0 0 20.84 18.63 Z"
        fill="#B06BFF"
      />
    </svg>
  )
}

function LogoWordmark({ className = 'text-xl' }: { className?: string }) {
  return (
    <span className={`font-bold leading-none tracking-tight text-ink ${className}`}>
      {APP_NAME}
    </span>
  )
}
