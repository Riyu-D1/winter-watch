import { FlaskConical } from "lucide-react";
import type { DataMode } from "@/lib/types";

interface DemoBannerProps {
  mode: DataMode | null;
  isDemoStreet: boolean;
}

/** Clearly labels sample data and browser-only demo storage. */
export function DemoBanner({ mode, isDemoStreet }: DemoBannerProps) {
  if (!isDemoStreet && mode !== "demo") return null;

  return (
    <div className="no-print border-b border-[#c5d9ec] bg-[#e4eff9] text-ink" role="note" aria-label="Demo information">
      <div className="wrap flex items-start gap-3 py-2.5 text-[0.83rem] leading-5 sm:items-center sm:text-sm">
        <FlaskConical aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue sm:mt-0" />
        <p>
          {isDemoStreet ? (
            <>
              <strong className="font-extrabold">Demo data.</strong> Every household, name and status on this street is
              fictional sample data.
            </>
          ) : (
            <>
              <strong className="font-extrabold">Demo mode.</strong> This street is stored only in this browser.
            </>
          )}{" "}
          {mode === "demo"
            ? "Demo mode is on: changes sync live between tabs on this device."
            : isDemoStreet
              ? "Shared through Supabase and kept separate from real streets."
              : null}
        </p>
      </div>
    </div>
  );
}
