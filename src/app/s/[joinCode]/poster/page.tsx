"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, PhoneCall, Printer } from "lucide-react";
import { StreetStateView } from "@/components/StreetStateView";
import { useStreetData } from "@/lib/useStreetData";

/**
 * Printable QR poster for one street.
 *
 * Put it up in a window, on a noticeboard or in a stairwell: neighbours scan
 * the code and land straight on the check-in page. Works without JavaScript
 * once printed, so it keeps working in a power cut.
 */
export default function PosterPage() {
  const params = useParams<{ joinCode: string }>();
  const joinCode = decodeURIComponent(String(params.joinCode ?? ""));
  const { snapshot, status, error, refresh } = useStreetData(joinCode);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const code = snapshot?.street.joinCode ?? joinCode;
  const baseUrl = (origin || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const joinUrl = baseUrl ? `${baseUrl}/s/${encodeURIComponent(code)}` : "";

  return (
    <main id="main" className="flex-1 bg-frost py-6 print:bg-white print:py-0">
      {status === "loading" ? <StreetStateView kind="loading" /> : null}
      {status === "not_found" ? <StreetStateView kind="not_found" joinCode={joinCode} /> : null}
      {status === "error" ? <StreetStateView kind="error" message={error} onRetry={() => void refresh()} /> : null}

      {snapshot && status === "ready" ? (
        <div className="wrap max-w-3xl">
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              href={`/s/${encodeURIComponent(code)}/coordinator`}
              className="btn btn-ghost btn-sm -ml-2 px-3"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to coordinator
            </Link>
            <button type="button" onClick={() => window.print()} className="btn btn-primary">
              <Printer aria-hidden="true" className="h-4 w-4" />
              Print poster
            </button>
          </div>

          <article
            data-snow
            aria-labelledby="poster-heading"
            className="poster-sheet mx-auto rounded-[22px] border-2 border-navy bg-paper px-6 py-8 text-center text-ink sm:px-12 sm:py-12 print:rounded-none print:border-0 print:px-0 print:py-0"
          >
            <p className="eyebrow">Winter Watch</p>
            <h1 id="poster-heading" className="mt-2 font-display text-[2.5rem] font-semibold leading-[1.02] sm:text-[3.4rem]">
              {snapshot.street.name}
            </h1>
            <p className="mt-2 text-lg font-bold text-muted">
              {snapshot.street.area ? `${snapshot.street.area} · ` : ""}
              Neighbours checking in
            </p>

            <div className="mt-7 flex justify-center">
              <div className="rounded-[18px] border-2 border-line bg-white p-4 sm:p-5">
                {joinUrl ? (
                  <QRCodeSVG
                    value={joinUrl}
                    size={300}
                    level="M"
                    marginSize={0}
                    bgColor="#ffffff"
                    fgColor="#0f2740"
                    title={`QR code to check in on ${snapshot.street.name}`}
                    className="h-auto w-full max-w-[260px] sm:max-w-[300px]"
                  />
                ) : (
                  <div className="skeleton h-[260px] w-[260px] sm:h-[300px] sm:w-[300px]" aria-hidden="true" />
                )}
              </div>
            </div>

            <p className="mt-6 text-[13px] font-bold text-muted">Join code</p>
            <p className="font-display text-[2rem] font-semibold leading-none tabular-nums sm:text-[2.4rem]">{code}</p>
            {joinUrl ? (
              <p className="mt-3 break-words text-sm font-bold text-blue">{joinUrl}</p>
            ) : null}

            <ol className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-3 sm:gap-4">
              {[
                "Scan the code or type the link into any phone.",
                "Find your home on the street list.",
                "Tap “I’m safe” or “I need help”. No app, no account, no phone number.",
              ].map((step, index) => (
                <li key={step} className="flex items-start gap-3 rounded-[12px] bg-frost px-4 py-3.5 print:border print:border-line">
                  <span
                    aria-hidden="true"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy text-sm font-extrabold text-white"
                  >
                    {index + 1}
                  </span>
                  <span className="text-[0.95rem] font-bold leading-6 text-ink">{step}</span>
                </li>
              ))}
            </ol>

            <p className="mx-auto mt-8 flex max-w-xl items-start justify-center gap-2.5 rounded-[12px] border-2 border-amber bg-amber-soft px-4 py-3.5 text-left text-[0.95rem] font-bold leading-6 text-ink">
              <PhoneCall aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                In a life-threatening emergency, call <strong className="font-extrabold">999</strong>. Winter Watch is a
                coordination tool, not an emergency service.
              </span>
            </p>

            {snapshot.street.isDemo ? (
              <p className="mt-5 text-[13px] font-bold text-muted">
                Demo street · 12 fictional households · sample data only
              </p>
            ) : null}
          </article>
        </div>
      ) : null}
    </main>
  );
}
