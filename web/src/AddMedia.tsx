import { useState } from 'react';
import { addMedia, isMedia } from './media.ts';

// Copies files onto this device, and shares them.
export function AddMedia({ accept = 'image/*,video/*', label = 'From this device', onAdded }: { label?: string; accept?: string; onAdded?: (names: string[]) => void }) {
  const [message, setMessage] = useState('');
  const pick = async (list: FileList | null) => {
    const files = [...list ?? []].filter((f) => isMedia(f.name));
    if (!files.length) { setMessage(!list?.length ? '' : "Those can't be used. Try GIF, PNG, JPG, WebP, MP4, or MOV."); return; }
    const count = `${files.length} ${files.length === 1 ? 'file' : 'files'}`;
    setMessage(`Copying ${count}…`);
    try {
      const names = await addMedia(files);
      setMessage(`Added ${count}.`);
      onAdded?.(names);
    } catch (e) { setMessage(`Couldn't save them: ${(e as Error).message}`); }
  };
  return (
    <>
      <label className="button">{label}
        <input type="file" hidden multiple accept={accept} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
      </label>
      {message && <p className="dim" role="status">{message}</p>}
    </>
  );
}
