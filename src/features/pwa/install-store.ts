/** Whether the app can be put on the home screen, and how. */
import { useSyncExternalStore } from 'react';

/** Chromium's event, which the DOM types do not include. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallWay = 'prompt' | 'ios' | null;

export const declinedKey = 'install-declined';

let offered: InstallPromptEvent | null = null;
let installed = false;
let declinedNow = false;
let watching = false;
const listeners = new Set<() => void>();
const changed = () => {
  for (const notify of listeners) notify();
};

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  // iPadOS asks for desktop sites, so it looks like a Mac with a touch screen.
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true);

export const needsInstallForPush = () => isIos() && !isStandalone();

function declined() {
  try {
    return declinedNow || localStorage.getItem(declinedKey) !== null;
  } catch {
    return declinedNow;
  }
}

export function installWay(): InstallWay {
  if (installed || isStandalone() || declined()) return null;
  if (offered) return 'prompt';
  const safari = !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
  return isIos() && safari ? 'ios' : null;
}

/** The browser offers once, early. It is kept until there is a good moment. */
export function watchInstall() {
  if (watching) return;
  watching = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offered = event as InstallPromptEvent; // This event name only ever carries this type.
    changed();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    changed();
  });
}

export function decline() {
  declinedNow = true;
  try {
    localStorage.setItem(declinedKey, 'yes');
  } catch {
    // Blocked storage: the "no" then lasts until the page closes.
  }
  changed();
}

/** How the offer ended, for a line that says so. */
export type Outcome = 'added' | 'later';

export async function install(): Promise<Outcome | null> {
  const event = offered;
  if (!event) return null;
  offered = null;
  const { outcome } = await event.prompt();
  if (outcome === 'dismissed') {
    decline();
    return 'later';
  }
  installed = true;
  changed();
  return 'added';
}

export function useInstall() {
  const way = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    installWay,
    () => null,
  );
  return { way, install, decline };
}
