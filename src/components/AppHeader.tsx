"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, Map, ShieldCheck, Snowflake } from "lucide-react";
import { BrandMark } from "./BrandMark";

type StreetRole = "resident" | "coordinator" | "volunteer";

interface AppHeaderProps {
  streetCode?: string;
  activeRole?: StreetRole;
}

const ROLE_TABS: { role: StreetRole; label: string; icon: typeof ClipboardCheck; suffix: string }[] = [
  { role: "resident", label: "Check in", icon: ClipboardCheck, suffix: "" },
  { role: "coordinator", label: "Coordinator", icon: Map, suffix: "/coordinator" },
  { role: "volunteer", label: "Volunteer", icon: ShieldCheck, suffix: "/volunteer" },
];

export function AppHeader({ streetCode, activeRole }: AppHeaderProps) {
  const pathname = usePathname();
  const onPrepare = pathname === "/prepare";
  const code = streetCode ? encodeURIComponent(streetCode) : "";

  return (
    <header className="no-print sticky top-0 z-50 border-b border-line/80 bg-frost/92 backdrop-blur-md">
      <div className="wrap flex h-[4.4rem] items-center justify-between gap-4">
        <BrandMark />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/prepare"
            aria-current={onPrepare ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-bold transition sm:px-4 ${
              onPrepare ? "bg-navy text-white" : "text-ink hover:bg-mist"
            }`}
          >
            <Snowflake aria-hidden="true" className="h-4 w-4" />
            <span className="hidden sm:inline">Winter safety tips</span>
            <span className="sm:hidden">Safety tips</span>
          </Link>
        </nav>
      </div>

      {streetCode && activeRole ? (
        <nav aria-label="Street views" className="border-t border-line/70 bg-white/65">
          <div className="wrap flex gap-1.5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {ROLE_TABS.map((tab) => {
              const active = tab.role === activeRole;
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.role}
                  href={`/s/${code}${tab.suffix}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[0.83rem] font-extrabold transition sm:text-sm ${
                    active ? "bg-navy text-white shadow-sm" : "text-muted hover:bg-mist hover:text-ink"
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
