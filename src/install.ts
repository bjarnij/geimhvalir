// Putting the game on the home screen. Android can ask the player directly; Apple only allows it from the browser's own Share menu, so there the game can just show the way.
interface InstallPrompt extends Event { prompt(): Promise<unknown> }

/** An iPad calls itself a Mac, but no Mac has a touch screen. */
export const ipad = /iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const apple = ipad || /iPhone|iPod/.test(navigator.userAgent);
/** Already running from the home screen, without the browser around it. */
export const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

let ready: InstallPrompt | undefined;
// Holding on to the event also stops the browser from showing its own banner over the game.
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ready = e as InstallPrompt; });
/** Opens the browser's install question. False if it has none, and the player needs to be shown the way instead. */
export function askToInstall() { if (!ready) return false; const p = ready; ready = undefined; void p.prompt().catch(() => {}); return true; }
