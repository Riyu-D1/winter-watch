import Link from "next/link";

interface BrandMarkProps {
  inverted?: boolean;
  href?: string;
}

/** Wordmark with a small lit-window emblem. */
export function BrandMark({ inverted = false, href = "/" }: BrandMarkProps) {
  return (
    <Link
      href={href}
      aria-label="Winter Watch home"
      className="inline-flex min-h-12 items-center gap-2.5 rounded-[10px] font-display text-[1.3rem] font-semibold tracking-[-0.02em]"
    >
      <span
        aria-hidden="true"
        className={`grid h-10 w-10 place-items-center rounded-[10px] ${
          inverted ? "bg-white/10 ring-1 ring-white/25" : "bg-navy"
        }`}
      >
        <svg viewBox="0 0 40 40" className="h-8 w-8" fill="none">
          <path d="M8 20.5 20 10l12 10.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 19.5V30h16V19.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="16.5" y="21" width="7" height="6.5" rx="1" fill="#f3b33d" />
          <path d="M20 21v6.5M16.5 24.25H23.5" stroke="#0f2740" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </span>
      <span>Winter Watch</span>
    </Link>
  );
}
