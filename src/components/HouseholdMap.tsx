"use client";

import dynamic from "next/dynamic";
import type { Alert, Household } from "@/lib/types";

export interface HouseholdMapProps {
  households: Household[];
  /** Active alert, so pins use the same alert-scoped status as the lists. */
  activeAlert?: Pick<Alert, "startedAt"> | null;
  selectedId?: string | null;
  onSelect?: (householdId: string) => void;
  className?: string;
}

const HouseholdMapInner = dynamic(() => import("./HouseholdMapInner").then((module) => module.HouseholdMapInner), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-live="polite"
      className="grid h-full min-h-[300px] w-full place-items-center bg-mist text-sm font-bold text-muted"
    >
      <span className="flex items-center gap-2">
        <span className="skeleton h-5 w-5 rounded-full" />
        Loading the street map…
      </span>
    </div>
  ),
});

/** Client-only Leaflet map. Kept behind a dynamic import so it never runs during SSR. */
export function HouseholdMap(props: HouseholdMapProps) {
  return <HouseholdMapInner {...props} />;
}
