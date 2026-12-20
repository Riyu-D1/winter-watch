/**
 * Small browser-storage helpers for the coordinator PIN handoff. Everything is
 * wrapped in try/catch because private browsing can block storage.
 */

const REMEMBERED_PIN_PREFIX = "winter-watch:coordinator-pin:";
const NEW_STREET_PIN_PREFIX = "winter-watch:new-street:";

/** The coordinator PIN remembered on this device for a street. */
export function readRememberedPin(joinCode: string): string | null {
  try {
    const value = window.localStorage.getItem(`${REMEMBERED_PIN_PREFIX}${joinCode}`);
    return value && /^\d{6}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberPin(joinCode: string, pin: string): void {
  try {
    window.localStorage.setItem(`${REMEMBERED_PIN_PREFIX}${joinCode}`, pin);
  } catch {
    // The coordinator can still type the PIN each time.
  }
}

export function forgetRememberedPin(joinCode: string): void {
  try {
    window.localStorage.removeItem(`${REMEMBERED_PIN_PREFIX}${joinCode}`);
  } catch {
    // Nothing to clear.
  }
}

/**
 * Hand the one-time PIN from the "Start a street" form to the coordinator page
 * in the same tab. sessionStorage is cleared as soon as the page reads it.
 */
export function stashNewStreetPin(joinCode: string, pin: string): void {
  try {
    window.sessionStorage.setItem(`${NEW_STREET_PIN_PREFIX}${joinCode}`, pin);
  } catch {
    // If storage is blocked the PIN can still be shared by the coordinator directly.
  }
}

export function takeNewStreetPin(joinCode: string): string | null {
  try {
    const key = `${NEW_STREET_PIN_PREFIX}${joinCode}`;
    const value = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    return value && /^\d{6}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}
