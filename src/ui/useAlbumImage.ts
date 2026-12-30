import { useEffect, useState } from 'react';

// One decode per art revision per renderer, shared by the player and preview.
// Never put a large PNG in the recurring playback snapshots.
let current: { key: number; ready: Promise<string | null> } | undefined;

function requestImage(key: number) {
  if (current?.key === key) return current.ready;
  const ready = glow.menuArt(key).then(async url => {
    if (!url) return null;
    const image = new Image();
    image.src = url;
    await image.decode();
    return url;
  }).catch(() => null);
  current = { key, ready };
  return ready;
}

export function useAlbumImage(key: number | undefined, thumbnail: string) {
  const [large, setLarge] = useState<{ key: number; url: string } | null>(null);
  useEffect(() => {
    setLarge(null);
    if (!key) {
      current = undefined;
      return;
    }
    let live = true;
    void requestImage(key).then(url => {
      if (live && url) setLarge({ key, url });
    });
    return () => { live = false; };
  }, [key]);
  return large && large.key === key ? large.url : thumbnail;
}
