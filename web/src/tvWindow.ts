// How the picture is fitted to the TV. It's kept on this device, and both windows read it.
export interface TvPicture { screen: 'flat' | 'crt'; edges: number } // edges: percent left black on every side
export const tvPicture = (): TvPicture => ({ screen: 'flat', edges: 0, ...JSON.parse(localStorage.getItem('tvPicture') ?? '{}') });
export const setTvPicture = (picture: TvPicture) => localStorage.setItem('tvPicture', JSON.stringify(picture)); // the TV window hears about it from the browser

// The TV window's width over its height.
export const windowShape = () => Number(localStorage.getItem('tvShape')) || 4 / 3;
// The shape the audience sees, so small copies match it. An old TV's converter takes a
// wide picture and squeezes it, so the window's own shape isn't the one that matters.
export const tvShape = () => (tvPicture().screen === 'crt' ? 4 / 3 : windowShape());

// Where the picture goes in the TV window. It's laid out in the shape the audience
// sees, then stretched sideways by as much as the converter will squeeze it.
export function fitTv(w: number, h: number, { screen, edges }: TvPicture) {
  const inside = 1 - (edges * 2) / 100;
  const height = h * inside;
  const width = screen === 'crt' ? (height * 4) / 3 : w * inside;
  return { width, height, stretch: (w * inside) / width };
}

// Opens the TV window, or brings it forward. Call straight from a tap or key.
export const openTv = () => { const tv = window.open('/#/tv', 'backtrack-tv', `popup,width=${Math.round(600 * tvShape())},height=600`); tv?.focus(); return tv; };
