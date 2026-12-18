import Link from "next/link";

interface BrandMarkProps {
  inverted?: boolean;
  href?: string;
}

/** Wordmark with a small roof-and-snowflake emblem. */
export function BrandMark({ inverted = false, href = "/" }: BrandMarkProps) {
  return (
    <Link
      href={href}
      aria-label="Winter Watch home"
      className="inline-flex min-h-11 items-center gap-2.5 rounded-xl font-display text-[1.3rem] font-semibold tracking-[-0.025em]"
    >
      <span
        aria-hidden="true"
        className={`grid h-10 w-10 place-items-center rounded-[13px] ${
          inverted ? "bg-white/10 ring-1 ring-white/20" : "bg-navy shadow-[0_6px_16px_rgba(13,39,66,0.22)]"
        }`}
      >
        <svg viewBox="0 0 40 40" className="h-8 w-8" fill="none">
          <path d="M8 20.5 20 10l12 10.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 19.5V30h16V19.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 20v10M15 25h10M16.5 21.5l7 7M23.5 21.5l-7 7" stroke="#f3b33d" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span>Winter Watch</span>
    </Link>
  );
}
