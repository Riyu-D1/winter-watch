import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  HeartHandshake,
  Lock,
  Map,
  PhoneCall,
  PhoneOff,
  ShieldCheck,
  Smartphone,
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

const TRUST = [
  {
    title: "Neighbours see the street list",
    body: "Anyone with the street link sees each home’s name, address label and status, plus what help is needed and any volunteer visit note. That is what lets people help.",
    icon: Eye,
  },
  {
    title: "Coordinators unlock a little more",
    body: "With the 6-digit coordinator PIN, coordinators see private household notes and exact pin positions, and can start alerts, assign visits and reset the street.",
    icon: Lock,
  },
  {
    title: "No accounts, no phone numbers",
    body: "Nobody signs up. Winter Watch never asks for a phone number, email address or medical history, and the join code is the only thing to share.",
    icon: PhoneOff,
  },
  {
    title: "A neighbour without a smartphone is still on the list",
    body: "They get a pin like any other home. Someone can check in on their behalf from the street page, and a volunteer marks the visit done after knocking.",
    icon: Smartphone,
  },
];

export default function HomePage() {
  return (
    <>
      <AppHeader />
      <main id="main" className="flex-1">
        <section className="border-b border-line">
          <div className="wrap grid items-center gap-10 py-10 lg:grid-cols-[1.04fr_0.96fr] lg:gap-14 lg:py-16 xl:py-[4.5rem]">
            <div className="rise-in">
              <p className="eyebrow">Winter emergencies, handled by neighbours</p>
              <h1 className="mt-3 max-w-[13ch] font-display text-[2.75rem] font-semibold leading-[0.98] text-ink sm:text-[3.6rem] lg:text-[4rem] xl:text-[4.35rem]">
                No one on your street has to <em className="font-medium italic text-blue">weather it alone.</em>
              </h1>
              <p className="mt-6 max-w-xl text-[1.125rem] leading-8 text-muted sm:text-xl sm:leading-9">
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

            <div className="rise-in lg:justify-self-end lg:w-full">
              <HeroStreetScene />
            </div>
          </div>
        </section>

        <section className="wrap pt-14 lg:pt-20" aria-labelledby="how-it-works-heading">
          <div className="max-w-2xl">
            <p className="eyebrow">How it works</p>
            <h2 id="how-it-works-heading" className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-[2.6rem]">
              From alert to front door in three steps.
            </h2>
            <p className="mt-4 text-lg leading-8 text-muted">
              A simple loop that works when the weather is bad, the power is off and people are worried.
            </p>
          </div>

          <ol className="mt-9 grid gap-4 md:grid-cols-3 md:gap-5">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li key={step.number} data-snow className="panel p-6 sm:p-7">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-[10px] bg-navy font-display text-xl font-semibold text-white">
                      {step.number}
                    </span>
                    <Icon aria-hidden="true" className="h-6 w-6 text-blue" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-semibold">{step.title}</h3>
                  <p className="mt-2.5 text-[1.02rem] leading-7 text-muted">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="wrap py-14 lg:py-20" aria-labelledby="trust-heading">
          <div className="max-w-2xl">
            <p className="eyebrow">Who sees what</p>
            <h2 id="trust-heading" className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-[2.6rem]">
              Open with neighbours. Private where it matters.
            </h2>
            <p className="mt-4 text-lg leading-8 text-muted">
              Winter Watch shares just enough for a street to look after each other, and nothing more. Here is exactly
              what is visible, and to whom.
            </p>
          </div>

          <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TRUST.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} data-snow className="panel flex flex-col p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-[10px] bg-mist text-blue" aria-hidden="true">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-[1.4rem] font-semibold leading-snug">{item.title}</h3>
                  <p className="mt-2 leading-7 text-muted">{item.body}</p>
                </li>
              );
            })}

            <li
              data-snow
              className="flex flex-col rounded-[18px] border-2 border-[#d9971e] bg-amber-soft p-6 shadow-[0_1px_2px_rgba(15,39,64,0.05),0_6px_18px_rgba(15,39,64,0.045)]"
            >
              <span className="grid h-11 w-11 place-items-center rounded-[10px] bg-ink text-amber" aria-hidden="true">
                <PhoneCall className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-[1.4rem] font-semibold leading-snug text-ink">
                In an emergency, call 999 first
              </h3>
              <p className="mt-2 leading-7 text-ink">
                Winter Watch is a coordination tool, not an emergency service. In a life-threatening emergency, call{" "}
                <strong className="font-extrabold">999</strong>. For urgent medical help that is not life-threatening,
                call NHS 111; for a power cut, call 105.
              </p>
            </li>
          </ul>
        </section>

        <section className="wrap pb-14 lg:pb-20" aria-labelledby="roles-heading">
          <div className="max-w-2xl">
            <p className="eyebrow">Three views</p>
            <h2 id="roles-heading" className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-[2.6rem]">
              One street. Three simple views.
            </h2>
            <p className="mt-4 text-lg leading-8 text-muted">
              Residents get two clear choices, coordinators get the full picture, and volunteers get a short list of
              neighbours to check on.
            </p>
          </div>

          <ul className="mt-9 grid gap-4 md:grid-cols-3 md:gap-5">
            {ROLES.map((role) => {
              const Icon = role.icon;
              return (
                <li key={role.label} data-snow className="panel flex">
                  <Link
                    href={role.href}
                    className="flex w-full flex-col rounded-[18px] p-6 transition-[background-color] duration-150 hover:bg-paper-soft sm:p-7"
                  >
                    <span className="grid h-12 w-12 place-items-center rounded-[10px] bg-mist text-blue" aria-hidden="true">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="mt-4 text-[13px] font-bold leading-5 text-blue">{role.label}</span>
                    <span className="mt-1 font-display text-[1.5rem] font-semibold leading-snug text-ink">
                      {role.title}
                    </span>
                    <span className="mt-2 flex-1 leading-7 text-muted">{role.body}</span>
                    <span className="text-link mt-4 inline-flex min-h-12 items-center gap-1.5 self-start text-[0.95rem]">
                      {role.linkLabel}
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-sm leading-6 text-muted">
            All three views open on the demo street: Elm Street, 12 fictional households. The demo coordinator PIN is{" "}
            <strong className="font-bold text-ink">123456</strong>.
          </p>
        </section>

        <section className="wrap pb-16 lg:pb-24" aria-labelledby="prepare-heading">
          <div data-snow className="panel flex flex-col gap-6 p-7 sm:p-9 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-navy text-amber" aria-hidden="true">
                <ClipboardCheck className="h-6 w-6" />
              </span>
              <div>
                <h2 id="prepare-heading" className="font-display text-2xl font-semibold sm:text-3xl">
                  Ready for the next cold snap?
                </h2>
                <p className="mt-2 max-w-2xl text-[1.02rem] leading-7 text-muted">
                  A short, practical checklist for before and during a power cut. Tick things off as you go, and
                  remember: in a life-threatening emergency, call 999.
                </p>
              </div>
            </div>
            <Link href="/prepare" className="btn btn-secondary shrink-0 self-start lg:self-auto">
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
