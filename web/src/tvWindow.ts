// The TV window's width over its height, so small copies match it.
export const tvShape = () => Number(localStorage.getItem('tvShape')) || 4 / 3;

// Opens the TV window, or brings it forward. Call straight from a tap or key.
export const openTv = () => window.open('/#/tv', 'backtrack-tv', `popup,width=${Math.round(600 * tvShape())},height=600`)?.focus();
