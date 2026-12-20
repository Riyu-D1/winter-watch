"use client";

import Link from "next/link";
import { CloudOff, Compass, FileQuestion, Home, RefreshCw } from "lucide-react";

interface StreetStateViewProps {
  kind: "loading" | "error" | "not_found";
  joinCode?: string;
  message?: string | null;
  onRetry?: () => void;
}

/** Shared loading, error and not-found states for every street page. */
export function StreetStateView({ kind, joinCode, message, onRetry }: StreetStateViewProps) {
  if (kind === "loading") {
    return (
      <main id="main" className="wrap flex-1 py-9 lg:py-12" aria-busy="true">
        <div role="status" aria-live="polite" className="space-y-6">
          <span className="sr-only">Loading your street…</span>
          <div className="skeleton h-16 w-full max-w-2xl rounded-[14px]" />
          <div className="space-y-2.5">
            <div className="skeleton h-10 w-64 max-w-[80%]" />
            <div className="skeleton h-5 w-full max-w-xl" />
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.08fr_0.92fr]">
            <div className="panel space-y-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="skeleton h-6 w-40" />
                <div className="skeleton h-8 w-24 rounded-[8px]" />
              </div>
              <div className="skeleton h-[330px] w-full rounded-[12px]" />
              <div className="grid grid-cols-3 gap-2.5">
                <div className="skeleton h-14" />
                <div className="skeleton h-14" />
                <div className="skeleton h-14" />
              </div>
            </div>
            <div className="space-y-4">
              <div className="skeleton h-24 w-full rounded-[18px]" />
              <div className="panel space-y-3 p-5">
                <div className="skeleton h-6 w-36" />
                <div className="skeleton h-5 w-full" />
                <div className="skeleton h-5 w-4/5" />
                <div className="skeleton h-12 w-36 rounded-[10px]" />
              </div>
              <div className="panel space-y-3 p-5">
                <div className="skeleton h-6 w-44" />
                <div className="skeleton h-5 w-full" />
                <div className="skeleton h-5 w-3/4" />
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const notFound = kind === "not_found";
  const title = notFound ? "We couldn’t find that street" : "We couldn’t load this street";
  const body = notFound
    ? `${
        joinCode ? `No street matches the code “${joinCode}”. ` : ""
      }Check the link from your coordinator, or ask them to send it again.`
    : (message ?? "Something went wrong while loading the street. Check your connection and try again.");

  return (
    <main id="main" className="wrap flex-1 py-12 lg:py-20">
      <div className="panel mx-auto max-w-2xl p-7 text-center sm:p-10">
        <span
          aria-hidden="true"
          className={`mx-auto grid h-16 w-16 place-items-center rounded-[14px] ${
            notFound ? "bg-mist text-blue" : "bg-help-soft text-help"
          }`}
        >
          {notFound ? <FileQuestion className="h-8 w-8" /> : <CloudOff className="h-8 w-8" />}
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold sm:text-4xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-lg text-[1.02rem] leading-7 text-muted">{body}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {!notFound && onRetry ? (
            <button type="button" onClick={onRetry} className="btn btn-primary">
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Try again
            </button>
          ) : null}
          <Link href="/" className="btn btn-secondary">
            <Home aria-hidden="true" className="h-4 w-4" />
            Go to the home page
          </Link>
          <Link href="/s/ELM-DEMO" className="btn btn-ghost">
            <Compass aria-hidden="true" className="h-4 w-4" />
            Open the demo street
          </Link>
        </div>
        {notFound ? (
          <p className="mt-5 text-sm font-semibold text-muted">
            Want to set up your own? Go home and choose <span className="font-bold text-ink">Start a street</span>.
          </p>
        ) : null}
      </div>
    </main>
  );
}
