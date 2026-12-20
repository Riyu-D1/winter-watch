import { BellRing, Snowflake, ThermometerSnowflake, Zap, type LucideIcon } from "lucide-react";
import { formatAlertTitle } from "@/lib/status";
import type { Alert } from "@/lib/types";

const ALERT_ICONS: Record<Alert["kind"], LucideIcon> = {
  cold_snap: ThermometerSnowflake,
  snow: Snowflake,
  power_cut: Zap,
};

interface AlertBannerProps {
  alert: Alert | null;
  streetName: string;
  showWhenInactive?: boolean;
}

/** Shows the street's current alert, or a calm "no alert" state when requested. */
export function AlertBanner({ alert, streetName, showWhenInactive = false }: AlertBannerProps) {
  if (!alert) {
    if (!showWhenInactive) return null;
    return (
      <div className="panel flex items-center gap-3 px-4 py-3.5 text-ink">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-mist text-blue" aria-hidden="true">
          <BellRing className="h-5 w-5" />
        </span>
        <p className="text-[0.95rem] font-semibold">
          No alert is active for {streetName} right now. You can still check in at any time.
        </p>
      </div>
    );
  }

  const Icon = ALERT_ICONS[alert.kind];
  return (
    <section
      aria-label="Current street alert"
      aria-live="polite"
      className="flex items-start gap-3.5 rounded-[18px] border-2 border-amber bg-amber-soft p-4 sm:items-center sm:p-5"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-ink text-amber" aria-hidden="true">
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-[1.3rem] font-semibold leading-tight text-ink sm:text-2xl">
          {formatAlertTitle(alert.kind, streetName)}
        </p>
        <p className="mt-1 text-sm font-semibold text-ink/80">
          Posted by your street coordinator. Check on neighbours if it is safe to do so, and check in again if you were
          marked safe before this alert started.
        </p>
      </div>
    </section>
  );
}
