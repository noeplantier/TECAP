import { useEffect } from 'react';
import { Image } from 'react-native';

/** Warms the image cache for the next cards so a swipe never shows a blank photo. */
export function usePrefetchImages(urls: ReadonlyArray<string | undefined>) {
  const key = urls.filter(Boolean).join('|');
  useEffect(() => {
    for (const url of key ? key.split('|') : []) {
      // A failed prefetch only means the photo loads when the card appears.
      try {
        void Promise.resolve(Image.prefetch(url)).catch(() => undefined);
      } catch {
        // ignore
      }
    }
  }, [key]);
}
