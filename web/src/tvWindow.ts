// Opening the TV window, and putting it back the way it was after it's closed.
const PLACE = 'tvPlace';
interface Place { left: number; top: number; width: number; height: number; full: boolean }
interface Area { left: number; top: number; width: number; height: number }
interface Screens { screens: Area[]; currentScreen: Area }

// The TV window's width over its height, so small copies match it.
export const tvShape = () => Number(localStorage.getItem('tvShape')) || 4 / 3;

export const isFull = () => Boolean(document.fullscreenElement) || matchMedia('(display-mode: fullscreen)').matches;

// The TV window calls this as it goes.
export function rememberPlace() {
  const place: Place = { left: screenX, top: screenY, width: innerWidth, height: innerHeight, full: isFull() };
  localStorage.setItem(PLACE, JSON.stringify(place));
}

// Where window.open should put it. Back to the start if its screen has gone, or
// if it would cover the performer's. A page can't reopen it in true full screen.
export function tvFeatures(place: Place | null, shape: number, screens: Screens | null) {
  const on = (s: Area) => place!.left + 1 >= s.left && place!.left < s.left + s.width && place!.top + 1 >= s.top && place!.top < s.top + s.height;
  const at = place && screens?.screens.find(on);
  if (!place || (screens && !at) || (place.full && (!at || at === screens!.currentScreen))) return `popup,width=${Math.round(600 * shape)},height=600`;
  return `popup,left=${place.left},top=${place.top},width=${place.width},height=${place.height}`;
}

// Chrome only lets a page put a window on another screen once it's been allowed to.
let screens: Screens | null = null;
const api = () => (window as { getScreenDetails?: () => Promise<Screens> }).getScreenDetails;
export async function canAskForScreens() {
  if (!api() || !(screen as { isExtended?: boolean }).isExtended) return false;
  const { state } = await navigator.permissions.query({ name: 'window-management' as PermissionName });
  if (state === 'granted') await askForScreens();
  return state === 'prompt';
}
export async function askForScreens() { screens = await api()!.call(window); }

// False if the browser blocked it. Call straight from a tap or key.
export function openTv() {
  const place = JSON.parse(localStorage.getItem(PLACE) ?? 'null') as Place | null;
  const tv = window.open('/#/tv', 'backtrack-tv', tvFeatures(place, tvShape(), screens));
  tv?.focus();
  return Boolean(tv);
}
