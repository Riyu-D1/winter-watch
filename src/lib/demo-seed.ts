import type {
  Alert,
  CheckIn,
  CheckInStatus,
  DataMode,
  DemoDatabase,
  Household,
  Need,
  Street,
  StreetSnapshot,
  Visit,
} from "./types";
import { getActiveAlert, isVisitStale } from "./status";

export const DEMO_JOIN_CODE = "ELM-DEMO";
export const DEMO_STREET_NAME = "Elm Street (demo)";
/** The demo street's coordinator PIN. Shown on screen wherever it is needed, because it is sample data. */
export const DEMO_PIN = "123456";
export const DEMO_CENTER = { lat: 51.5364, lng: -0.1033 };
export const DEFAULT_MAP_CENTER = DEMO_CENTER;

/** A stable centre for a newly created street so its first homes appear on a map. */
export function getStreetCenter(streetId: string): { lat: number; lng: number } {
  let hash = 0;
  for (let i = 0; i < streetId.length; i += 1) hash = (hash * 31 + streetId.charCodeAt(i)) >>> 0;
  const angle = ((hash % 360) * Math.PI) / 180;
  const radius = 0.008;
  return {
    lat: DEMO_CENTER.lat + Math.cos(angle) * radius,
    lng: DEMO_CENTER.lng + Math.sin(angle) * radius,
  };
}

function minutesAgo(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

interface SeedHousehold {
  id: string;
  displayName: string;
  addressLabel: string;
  lat: number;
  lng: number;
  priority: boolean;
  notes: string;
  checkIn?: { status: CheckInStatus; needs?: Need[]; message?: string; minutesAgo: number };
  visit?: { volunteerName: string; status: "assigned" | "visited"; note?: string; minutesAgo: number };
}

/**
 * The demo street is deliberately fictional sample data.
 * Status mix: 4 safe, 3 need help, 5 not checked in (two of them priority).
 */
const DEMO_HOUSEHOLDS: SeedHousehold[] = [
  {
    id: "demo-h01",
    displayName: "Ada Whitfield",
    addressLabel: "1 Elm Street",
    lat: 51.53678,
    lng: -0.10398,
    priority: true,
    notes: "Lives alone. Likes a knock and a quick chat.",
    checkIn: { status: "safe", minutesAgo: 46 },
  },
  {
    id: "demo-h02",
    displayName: "Bernard Okafor",
    addressLabel: "3 Elm Street",
    lat: 51.53692,
    lng: -0.10355,
    priority: false,
    notes: "",
  },
  {
    id: "demo-h03",
    displayName: "Priya Shah",
    addressLabel: "5 Elm Street",
    lat: 51.53704,
    lng: -0.10312,
    priority: false,
    notes: "Hard of hearing. Please knock loudly.",
    checkIn: {
      status: "needs_help",
      needs: ["medicine", "welfare_visit"],
      message: "My repeat prescription is waiting at the pharmacy and I can't get there in the snow.",
      minutesAgo: 18,
    },
  },
  {
    id: "demo-h04",
    displayName: "Tom & Jean Ellis",
    addressLabel: "8 Elm Street",
    lat: 51.53694,
    lng: -0.1026,
    priority: true,
    notes: "Both in their 80s. No family nearby.",
  },
  {
    id: "demo-h05",
    displayName: "Marcus Green",
    addressLabel: "10 Elm Street",
    lat: 51.53658,
    lng: -0.10222,
    priority: false,
    notes: "",
    checkIn: { status: "safe", minutesAgo: 31 },
  },
  {
    id: "demo-h06",
    displayName: "Sofia Alvarez",
    addressLabel: "12 Elm Street",
    lat: 51.5363,
    lng: -0.1038,
    priority: false,
    notes: "Young children at home.",
    checkIn: {
      status: "needs_help",
      needs: ["food", "heating"],
      message: "The heating has been off since this morning and we're running low on food.",
      minutesAgo: 11,
    },
    visit: {
      volunteerName: "Jo (demo volunteer)",
      status: "visited",
      note: "Dropped off soup, bread and two blankets.",
      minutesAgo: 4,
    },
  },
  {
    id: "demo-h07",
    displayName: "Kenji Watanabe",
    addressLabel: "15 Elm Street",
    lat: 51.53605,
    lng: -0.10332,
    priority: false,
    notes: "",
    checkIn: { status: "safe", minutesAgo: 24 },
  },
  {
    id: "demo-h08",
    displayName: "Doreen Price",
    addressLabel: "17 Elm Street",
    lat: 51.53586,
    lng: -0.10292,
    priority: true,
    notes: "Oxygen concentrator at home. Check first if the power goes out.",
  },
  {
    id: "demo-h09",
    displayName: "Leah Brennan",
    addressLabel: "20 Elm Street",
    lat: 51.536,
    lng: -0.10238,
    priority: false,
    notes: "",
  },
  {
    id: "demo-h10",
    displayName: "Omar Haddad",
    addressLabel: "22 Elm Street",
    lat: 51.53602,
    lng: -0.10298,
    priority: false,
    notes: "",
    checkIn: { status: "safe", minutesAgo: 39 },
  },
  {
    id: "demo-h11",
    displayName: "Grace Lin",
    addressLabel: "24 Elm Street",
    lat: 51.53538,
    lng: -0.10258,
    priority: false,
    notes: "",
    checkIn: {
      status: "needs_help",
      needs: ["lift"],
      message: "Hospital appointment at 3pm and my usual lift has been cancelled.",
      minutesAgo: 6,
    },
    visit: {
      volunteerName: "Sam (demo volunteer)",
      status: "assigned",
      note: "",
      minutesAgo: 3,
    },
  },
  {
    id: "demo-h12",
    displayName: "Frank Dobson",
    addressLabel: "26 Elm Street",
    lat: 51.5355,
    lng: -0.10368,
    priority: false,
    notes: "",
  },
];

/** A fresh copy of the demo street. Calling it again resets every sample value. */
export function createDemoSeed(now: Date = new Date()): DemoDatabase {
  const streetId = "demo-street";
  const street: Street = {
    id: streetId,
    name: DEMO_STREET_NAME,
    joinCode: DEMO_JOIN_CODE,
    area: "Northfield (demo area)",
    isDemo: true,
    createdAt: minutesAgo(now, 24 * 60),
    // Demo mode keeps the PIN locally in plain text so it can be checked without async crypto.
    coordinatorPin: DEMO_PIN,
  };

  const households: DemoDatabase["households"] = DEMO_HOUSEHOLDS.map((household) => ({
    id: household.id,
    streetId,
    displayName: household.displayName,
    addressLabel: household.addressLabel,
    lat: household.lat,
    lng: household.lng,
    priority: household.priority,
    notes: household.notes,
    createdAt: minutesAgo(now, 20 * 60),
  }));

  const checkIns: CheckIn[] = [];
  const visits: Visit[] = [];

  DEMO_HOUSEHOLDS.forEach((household) => {
    if (household.checkIn) {
      checkIns.push({
        id: `demo-c-${household.id}`,
        householdId: household.id,
        status: household.checkIn.status,
        needs: household.checkIn.needs ?? [],
        message: household.checkIn.message ?? "",
        createdAt: minutesAgo(now, household.checkIn.minutesAgo),
      });
    }
    if (household.visit) {
      visits.push({
        id: `demo-v-${household.id}`,
        householdId: household.id,
        volunteerName: household.visit.volunteerName,
        status: household.visit.status,
        note: household.visit.note ?? "",
        updatedAt: minutesAgo(now, household.visit.minutesAgo),
      });
    }
  });

  const alerts: Alert[] = [];

  return {
    version: 1,
    streets: [street],
    households,
    checkIns,
    alerts,
    visits,
  };
}

/** Build a complete street snapshot from database-shaped records. */
export function buildSnapshot(
  street: Street,
  households: DemoDatabase["households"],
  checkIns: CheckIn[],
  alerts: Alert[],
  visits: Visit[],
): StreetSnapshot {
  // Latest check-in and visit win, even if a backend returns older rows as well.
  const latestCheckIn = new Map<string, CheckIn>();
  for (const checkIn of [...checkIns].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    if (!latestCheckIn.has(checkIn.householdId)) latestCheckIn.set(checkIn.householdId, checkIn);
  }

  const latestVisit = new Map<string, Visit>();
  for (const visit of [...visits].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))) {
    if (!latestVisit.has(visit.householdId)) latestVisit.set(visit.householdId, visit);
  }

  const enriched: Household[] = households.map((household) => {
    const checkIn = latestCheckIn.get(household.id) ?? null;
    const rawVisit = latestVisit.get(household.id) ?? null;
    // A visit only answers the check-in it was made for. If someone asks for
    // help again after a finished visit, that old visit no longer counts.
    const visit = isVisitStale(rawVisit, checkIn) ? null : rawVisit;
    return { ...household, checkIn, visit };
  });

  return {
    street,
    households: enriched,
    alerts,
    activeAlert: getActiveAlert(alerts),
    locked: !street.coordinatorPin,
    unlocked: false,
  };
}

export function brandFontName(mode: DataMode): string {
  return mode === "supabase" ? "Shared mode" : "Demo mode";
}
