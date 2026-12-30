// How the picture is fitted to the TV. It's kept on this device, and both windows read it.
// edges: percent of each side the TV cuts off. Backgrounds still fill it, and the rest is laid out inside it.
// whole: videos and images are made to fit, instead of filling the screen and losing their sides.
export interface TvPicture { screen: 'flat' | 'crt'; edges: number; whole: boolean }
export const FLAT: TvPicture = { screen: 'flat', edges: 0, whole: false };
export const CRT: TvPicture = { screen: 'crt', edges: 4, whole: false };
export const tvPicture = (): TvPicture => ({ ...FLAT, ...JSON.parse(localStorage.getItem('tvPicture') ?? '{}') });
export const setTvPicture = (picture: TvPicture) => localStorage.setItem('tvPicture', JSON.stringify(picture)); // the TV window hears about it from the browser

// The TV window's width over its height.
export const windowShape = () => Number(localStorage.getItem('tvShape')) || 4 / 3;
// The shape the audience sees, so small copies match it. An old TV's converter takes a
// wide picture and squeezes it, so the window's own shape isn't the one that matters.
export const tvShape = () => (tvPicture().screen === 'crt' ? 4 / 3 : windowShape());

// The size to lay the picture out at in the TV window: the shape the audience sees. It's
// then stretched sideways by as much as the converter will squeeze it.
export function fitTv(w: number, h: number, screen: TvPicture['screen']) {
  const width = screen === 'crt' ? (h * 4) / 3 : w;
  return { width, height: h, stretch: w / width };
}

// Opens the TV window, or brings it forward. Call straight from a tap or key.
export const openTv = () => { const tv = window.open('/#/tv', 'backtrack-tv', `popup,width=${Math.round(600 * tvShape())},height=600`); tv?.focus(); return tv; };
