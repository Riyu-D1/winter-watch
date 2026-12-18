import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  HeartHandshake,
  Map,
  ShieldCheck,
  Snowflake,
  UserRound,
  UsersRound,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { HeroStreetScene } from "@/components/HeroStreetScene";
import { SiteFooter } from "@/components/SiteFooter";
import { StartJoinPanel } from "@/components/StartJoinPanel";

const STEPS = [
  {
    number: "1",
    title: "Start an alert",
    body: "The street coordinator posts a cold snap, snow or power cut alert, so everyone knows what they are facing together.",
    icon: BellRing,
  },
  {
    number: "2",
    title: "Neighbours check in",
    body: "One tap says “I’m safe” or “I need help”, with what is needed: heating, food, medicine, a lift or a welfare visit.",
    icon: HeartHandshake,
  },
  {
    number: "3",
    title: "Volunteers visit",
    body: "The coordinator sees who is missing. Priority households come first, and volunteers take a visit and mark it done.",
    icon: ShieldCheck,
  },
];

const ROLES = [
  {
    label: "For residents",
    title: "Check in from any phone",
    body: "Two big buttons, large text and no account. Change your answer whenever things change.",
    href: "/s/ELM-DEMO",
    linkLabel: "Try the resident view",
    icon: UserRound,
  },
  {
    label: "For coordinators",
    title: "See the whole street at a glance",
    body: "A live map, clear counters and a priority list showing who needs help and who has not checked in yet.",
    href: "/s/ELM-DEMO/coordinator",
    linkLabel: "Try the coordinator view",
    icon: Map,
  },
  {
    label: "For volunteers",
    title: "Take the next useful visit",
    body: "See neighbours who need help or a knock, take a visit, then mark it done with an optional note.",
    href: "/s/ELM-DEMO/volunteer",
    linkLabel: "Try the volunteer view",
    icon: UsersRound,
  },
];

export default function HomePage() {
  return (
    <>
      <AppHeader />
      <main id="main" className="flex-1">
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(155,196,230,0.38),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(255,255,255,0.9),transparent_50%)]"
          />
          <div className="wrap relative grid items-center gap-10 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:py-16 xl:py-20">
            <div className="rise-in">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/85 px-4 py-2 text-sm font-bold text-blue shadow-[0_4px_14px_rgba(16,42,67,0.05)]">
                <Snowflake aria-hidden="true" className="h-4 w-4" />
                Winter emergencies, handled by neighbours
              </span>
              <h1 className="mt-6 max-w-[13ch] font-display text-[2.7rem] font-semibold leading-[0.98] text-ink sm:text-[3.6rem] lg:text-[4rem] xl:text-[4.4rem]">
                No one on your street has to <em className="font-medium italic text-blue">weather it alone.</em>
              </h1>
              <p className="mt-6 max-w-xl text-[1.06rem] leading-8 text-muted sm:text-lg">
                Winter Watch helps a street through a cold snap, snowstorm or power cut: residents check in, the
                coordinator sees who needs help, and volunteers visit.
              </p>

              <StartJoinPanel />

              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5 text-sm font-bold text-muted" aria-label="Good to know">
                <li className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-safe" />
                  No app or account
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-safe" />
                  Works on any phone
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-safe" />
                  No phone numbers stored
                </li>
              </ul>
            </div>

            <div className="rise-in-delay lg:justify-self-end">
              <HeroStreetScene />
            </div>
          </div>
        </section>

        <section className="wrap pt-12 lg:pt-20" aria-labelledby="how-it-works-heading">
          <div className="max-w-2xl">
            <h2 id="how-it-works-heading" className="font-display text-3xl font-semibold leading-tight sm:text-[2.6rem]">
              From alert to front door in three steps.
            </h2>
            <p className="mt-4 text-lg leading-8 text-muted">
              A simple loop that works when the weather is bad, the power is off and people are worried.
            </p>
          </div>

          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.number}
                  className={`relative border-t-2 border-line pt-7 md:border-t-0 md:pt-0 ${
                    index > 0 ? "md:border-l md:border-line md:pl-8" : ""
                  } ${index < STEPS.length - 1 ? "md:pr-8" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-mist font-display text-xl font-semibold text-blue">
                      {step.number}
                    </span>
                    <Icon aria-hidden="true" className="h-6 w-6 text-blue" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-semibold">{step.title}</h3>
                  <p className="mt-2.5 leading-7 text-muted">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="wrap py-16 lg:py-24" aria-labelledby="roles-heading">
          <div className="panel overflow-hidden">
            <div className="grid lg:grid-cols-[0.84fr_1.16fr]">
              <div className="on-dark relative overflow-hidden bg-navy p-8 text-white sm:p-10">
                <Snowflake
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-8 -top-8 h-44 w-44 text-white/[0.06]"
                />
                <div className="relative">
                  <h2 id="roles-heading" className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
                    One street. Three simple views.
                  </h2>
                  <p className="mt-4 max-w-md text-[1.02rem] leading-8 text-white/75">
                    Everyone sees only what they need. Residents get two clear choices, coordinators get the full
                    picture, and volunteers get a short list of neighbours to check on.
                  </p>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <Link href="/s/ELM-DEMO" className="btn btn-amber">
                      Open the demo street
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  </div>
                  <p className="mt-4 text-xs font-semibold leading-5 text-white/55">
                    Filled with 12 fictional households, clearly labelled as demo data.
                  </p>
                </div>
              </div>

              <ul className="divide-y divide-line">
                {ROLES.map((role) => {
                  const Icon = role.icon;
                  return (
                    <li key={role.label} className="group">
                      <Link
                        href={role.href}
                        className="flex h-full flex-col gap-4 p-6 transition hover:bg-frost sm:flex-row sm:items-start sm:gap-5 sm:p-7"
                      >
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-mist text-blue">
                          <Icon aria-hidden="true" className="h-6 w-6" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-[0.78rem] font-extrabold tracking-[0.02em] text-blue">{role.label}</span>
                          <span className="mt-1 block font-display text-[1.45rem] font-semibold leading-snug text-ink">
                            {role.title}
                          </span>
                          <span className="mt-2 block leading-7 text-muted">{role.body}</span>
                          <span className="text-link mt-3 inline-flex items-center gap-1.5 text-sm">
                            {role.linkLabel}
                            <ArrowRight
                              aria-hidden="true"
                              className="h-4 w-4 transition group-hover:translate-x-0.5"
                            />
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        <section className="wrap pb-20" aria-labelledby="prepare-heading">
          <div className="flex flex-col gap-6 rounded-[28px] border border-[#c8dcec] bg-[#e8f2fa] p-7 sm:p-9 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-blue shadow-sm">
                <ClipboardCheck aria-hidden="true" className="h-6 w-6" />
              </span>
              <div>
                <h2 id="prepare-heading" className="font-display text-2xl font-semibold sm:text-3xl">
                  Ready for the next cold snap?
                </h2>
                <p className="mt-2 max-w-2xl leading-7 text-muted">
                  A short, practical checklist for before and during a power cut. Tick things off as you go, and
                  remember: in a life-threatening emergency, call 999.
                </p>
              </div>
            </div>
            <Link href="/prepare" className="btn btn-secondary shrink-0">
              Read the checklist
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
