export type StoryPhoto = { url: string; caption: string };

/** Signed URLs of one file differ only by their token. */
const fileOf = (url: string) => url.split('?')[0]!;

/** The main photo first (with its caption if the gallery has it), then the others, once each. */
export function storyPhotos(mainUrl: string | undefined, gallery: StoryPhoto[]): StoryPhoto[] {
  const result: StoryPhoto[] = [];
  const seen = new Set<string>();
  const add = (photo: StoryPhoto) => {
    const file = fileOf(photo.url);
    if (!photo.url || seen.has(file)) return;
    seen.add(file);
    result.push(photo);
  };
  if (mainUrl)
    add({
      url: mainUrl,
      caption: gallery.find((item) => fileOf(item.url) === fileOf(mainUrl))?.caption ?? '',
    });
  gallery.forEach(add);
  return result;
}
