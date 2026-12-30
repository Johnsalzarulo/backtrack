// Storage paths for media files. Vercel's download links break on characters
// such as # and ?, so anything unusual is written as ~ and its hex bytes.
export const toPath = (name: string) => name.replace(/[^a-z0-9 ._-]/gu, (c) => [...new TextEncoder().encode(c)].map((b) => `~${b.toString(16).padStart(2, '0')}`).join(''));
export const fromPath = (path: string) => path.replace(/(~[0-9a-f]{2})+/g, (run) => new TextDecoder().decode(Uint8Array.from(run.slice(1).split('~'), (h) => parseInt(h, 16))));
