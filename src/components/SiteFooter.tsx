import Link from "next/link";
import { PhoneCall } from "lucide-react";
import { BrandMark } from "./BrandMark";

export function SiteFooter({ minimal = false }: { minimal?: boolean }) {
  return (
    <footer className="no-print mt-auto bg-navy text-white">
      <div className="wrap grid gap-8 py-10 md:grid-cols-[1.1fr_0.9fr] md:items-start md:py-12">
        <div>
          <div className="on-dark">
            <BrandMark inverted />
          </div>
          <p className="mt-4 max-w-md text-[0.95rem] leading-7 text-white/80">
            Winter Watch helps a street look out for itself during a cold snap, snowstorm or power cut. It is a
            coordination tool, not an emergency service.
          </p>
        </div>

        <div className="grid gap-5">
          <div className="flex items-start gap-3 rounded-[12px] border border-amber/45 bg-amber/10 p-4">
            <PhoneCall aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber" />
            <p className="text-sm leading-6 text-white/90">
              <strong className="font-bold text-white">In a life-threatening emergency, call 999.</strong> If you
              are worried about someone&apos;s immediate safety, contact the emergency services first.
            </p>
          </div>
          {!minimal ? (
            <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-1 text-sm font-bold text-white/85">
              <Link className="inline-flex min-h-12 items-center hover:text-amber" href="/">
                Home
              </Link>
              <Link className="inline-flex min-h-12 items-center hover:text-amber" href="/prepare">
                Winter safety tips
              </Link>
              <Link className="inline-flex min-h-12 items-center hover:text-amber" href="/s/ELM-DEMO">
                Demo street
              </Link>
            </nav>
          ) : null}
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="wrap flex flex-col gap-2 py-5 text-[13px] font-semibold text-white/70 sm:flex-row sm:items-center sm:justify-between">
          <p>Winter Watch · Built for Hackstead: Winterfest 2026</p>
          <p>No phone numbers. No private medical details. Just enough to help.</p>
        </div>
      </div>
    </footer>
  );
}
