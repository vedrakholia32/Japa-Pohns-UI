export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Crops an uploaded photo to a centered square and shrinks it to `size` px, returned as a
 * small WebP (or JPEG) data URL so it fits in browser storage. When the backend exists,
 * upload the file to the API instead and store the URL it returns.
 */
export async function photoToDataUrl(file: File, size = 480): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (JPG, PNG or WebP).');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('That photo is over 10 MB. Choose a smaller one.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file could not be read as an image.');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const webp = canvas.toDataURL('image/webp', 0.8);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.82);
}
