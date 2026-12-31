// The few choices made for a new song before it's saved, so songs don't all start out the same.
import { chosen } from './model.ts';
import type { Song, Visuals } from './model.ts';

export interface Basics { kit: string; pad: string; bass: string; beat: string; chorusBeat: string; visuals: Visuals }
export const PLAIN: Basics = { kit: 'Basic', pad: 'soft', bass: 'soft', beat: 'Backbeat 8ths', chorusBeat: 'Backbeat 8ths', visuals: {} };

export const isLoud = (partName: string) => /^(Chorus|Refrain|Hook)\b/.test(partName);

// The scene the fewest songs use. The first of them, if there are several.
export function freshScene(songs: Song[], scenes: string[]): string {
  const uses = (scene: string) => songs.filter((s) => (chosen(s.visuals).scene ?? 'constellation') === scene).length;
  return scenes.filter((s) => s !== 'none').reduce((best, s) => (uses(s) < uses(best) ? s : best));
}

export const withBasics = (song: Song, { kit, pad, bass, beat, chorusBeat, visuals }: Basics): Song => ({
  ...song, kit, pad, bass, visuals,
  sections: song.sections.map((s) => ({ ...s, pattern: isLoud(s.name) ? chorusBeat : beat })),
});
