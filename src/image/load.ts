export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_FILE_BYTES = 60 * 1024 * 1024;
export const MAX_PIXELS = 120_000_000;

const EXTENSION_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function typeOf(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_TYPES[ext] ?? '';
}

/** Returns a message for the user if the file can't be used, otherwise null. */
export function checkFile(file: File): string | null {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(typeOf(file))) {
    return 'That file type isn’t supported. Choose a JPG, PNG or WebP photo.';
  }
  if (file.size > MAX_FILE_BYTES) {
    return `That photo is over ${MAX_FILE_BYTES / 1024 / 1024} MB. Choose a smaller one or resize it first.`;
  }
  return null;
}

/** Decode a photo, applying its EXIF rotation so phone photos aren't sideways. */
export async function decodeFile(file: File): Promise<ImageBitmap> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('That file couldn’t be read as a photo. It may be damaged. Try another one.');
  }
  if (bitmap.width * bitmap.height > MAX_PIXELS) {
    bitmap.close();
    throw new Error('That photo is larger than 120 megapixels. Resize it first and try again.');
  }
  return bitmap;
}

export async function loadSample(): Promise<File> {
  const res = await fetch(`${import.meta.env.BASE_URL}sample.jpg`);
  if (!res.ok) throw new Error('The sample photo couldn’t be loaded.');
  return new File([await res.blob()], 'sample.jpg', { type: 'image/jpeg' });
}
