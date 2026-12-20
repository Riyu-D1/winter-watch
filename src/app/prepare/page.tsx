"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, PhoneCall, Printer, RotateCcw } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";

const SECTIONS = [
  {
    title: "Before the cold snap or storm",
    items: [
      "Save the number of someone nearby who can help, and agree who will check on whom.",
      "Keep a torch, spare batteries, a charged power bank and a battery or wind-up radio handy.",
      "Have at least a few days of any medicines you need, and keep a written list of them.",
      "Store some food that does not need cooking, plus bottled water, in case the power goes out.",
      "Know where your stopcock, fuse box and gas meter are, and keep the emergency numbers for your utilities nearby.",
      "Keep blankets, warm layers, hats and hot-water bottles together where you can find them in the dark.",
    ],
  },
  {
    title: "During a power cut",
    items: [
      "Check on neighbours who live alone, are older or have a health condition, especially if they are on the street's priority list.",
      "Use torches or battery candles, not open flames, and keep candles away from curtains and pets.",
      "Keep fridges and freezers closed as much as possible, and throw away food that has warmed up.",
      "If it is safe, unplug appliances like kettles and heaters so they do not switch on unexpectedly when power returns.",
      "Keep one room warm and close off unused rooms. Layer up, eat regular warm meals and drink hot drinks.",
      "Never bring a camping stove, barbecue or generator indoors, and never run a car in a garage.",
    ],
  },
  {
    title: "In very cold weather",
    items: [
      "Keep your home at least 18°C if you can, especially the room you sleep in, and wear layers.",
      "Have hot meals and drinks regularly, and move around gently to stay warm.",
      "Check on neighbours, and ask for help if your home is hard to heat or you feel unwell.",
    ],
  },
  {
    title: "When someone needs more than a neighbour",
    items: [
      "If someone is in immediate danger, call 999 and follow the operator's instructions.",
      "If you are worried about someone's health but it is not life-threatening, call NHS 111.",
      "For a power cut, call 105 to reach your electricity network operator, or report it to your supplier.",
    ],
  },
];

const STORAGE_KEY = "winter-watch:prepare-checklist";

export default function PreparePage() {
  const [checked, setChecked] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) setChecked(parsed.filter((item): item is string => typeof item === "string"));
      }
    } catch {
      // Checklist still works without saved progress.
    }
  }, []);

  function toggle(id: string) {
    setChecked((previous) => {
      const next = previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  }

  function reset() {
    setChecked([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }

  const allIds = SECTIONS.flatMap((section, sectionIndex) => section.items.map((_, itemIndex) => `${sectionIndex}-${itemIndex}`));
  const total = allIds.length;
  const done = checked.filter((id) => allIds.includes(id)).length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const allDone = done === total;

  return (
    <>
      <AppHeader />
      <main id="main" className="flex-1 py-8 lg:py-12">
        <div className="wrap max-w-4xl">
          <div className="print-only mb-6 border-b border-ink pb-4">
            <p className="font-display text-2xl font-semibold">Winter Watch — winter safety checklist</p>
            <p className="mt-1 text-sm font-bold">winter-watch · In a life-threatening emergency, call 999.</p>
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Winter safety tips</p>
              <h1 className="mt-1.5 font-display text-[2.2rem] font-semibold leading-[1.05] sm:text-[3rem]">
                Ready for a cold snap or power cut
              </h1>
              <p className="mt-3 max-w-2xl text-[1.08rem] leading-8 text-muted">
                A short, practical checklist for you and your neighbours. Tick things off as you go; your progress stays
                on this device.
              </p>
            </div>
            <button type="button" onClick={() => window.print()} className="btn btn-secondary no-print shrink-0 self-start sm:self-auto">
              <Printer aria-hidden="true" className="h-4 w-4" />
              Print checklist
            </button>
          </div>

          <div
            role="note"
            aria-label="Emergency information"
            className="mt-6 flex items-start gap-3.5 rounded-[14px] border-2 border-amber bg-amber-soft p-4 sm:p-5"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-ink text-amber" aria-hidden="true">
              <PhoneCall className="h-5 w-5" />
            </span>
            <p className="text-[1.02rem] font-bold leading-7 text-ink">
              In a life-threatening emergency, call <strong className="font-extrabold">999</strong>. For urgent medical
              help that is not life-threatening, call NHS 111. For a power cut, call 105.
            </p>
          </div>

          <div data-snow className="panel mt-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-base font-bold text-ink">
                {allDone ? "All done. Keep this list somewhere handy." : "Your progress"}
              </p>
              <p className="text-sm font-bold tabular-nums text-muted">
                {done} of {total} done
              </p>
            </div>
            <div
              role="progressbar"
              aria-label="Checklist progress"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              aria-valuetext={`${done} of ${total} done`}
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-mist"
            >
              <div
                className="h-full rounded-full bg-blue transition-[width] duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="sr-only" role="status" aria-live="polite">
              {done} of {total} done
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {SECTIONS.map((section, sectionIndex) => (
              <section
                key={section.title}
                data-snow
                className="panel p-5 sm:p-7"
                aria-labelledby={`prepare-section-${sectionIndex}`}
              >
                <div className="flex items-baseline gap-3">
                  <span
                    aria-hidden="true"
                    className="font-display text-xl font-semibold leading-none text-blue tabular-nums"
                  >
                    {sectionIndex + 1}
                  </span>
                  <h2 id={`prepare-section-${sectionIndex}`} className="font-display text-2xl font-semibold leading-tight">
                    {section.title}
                  </h2>
                </div>
                <ul className="mt-4 space-y-1.5">
                  {section.items.map((item, itemIndex) => {
                    const id = `${sectionIndex}-${itemIndex}`;
                    const isChecked = checked.includes(id);
                    return (
                      <li key={id}>
                        <label
                          htmlFor={`check-${id}`}
                          className={`flex min-h-[56px] cursor-pointer items-start gap-3.5 rounded-[12px] border-2 px-3.5 py-3 transition-[background-color,border-color] duration-150 ${
                            isChecked ? "border-safe/25 bg-safe-soft" : "border-transparent hover:border-line hover:bg-frost"
                          }`}
                        >
                          <input
                            id={`check-${id}`}
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggle(id)}
                            className="mt-1 h-6 w-6 shrink-0 cursor-pointer rounded"
                          />
                          <span
                            className={`text-[1.02rem] leading-7 ${
                              isChecked ? "font-semibold text-muted line-through decoration-safe/50" : "text-ink"
                            }`}
                          >
                            {item}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <div data-snow className="panel mt-6 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div>
              <h2 className="font-display text-2xl font-semibold">Help your street get ready</h2>
              <p className="mt-1.5 max-w-xl leading-7 text-muted">
                Start a street, mark the neighbours who may need checking first, and share the check-in link before the
                bad weather arrives.
              </p>
            </div>
            <div className="no-print flex shrink-0 flex-wrap gap-2.5">
              <button type="button" onClick={reset} disabled={done === 0} className="btn btn-secondary">
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Reset ticks
              </button>
              <Link href="/" className="btn btn-primary">
                Start a street
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <p className="mt-5 text-sm leading-6 text-muted">
            This checklist is general winter safety guidance. Always follow instructions from the emergency services,
            your local council and your utility provider.
          </p>
        </div>
      </main>
      <SiteFooter minimal />
    </>
  );
}
