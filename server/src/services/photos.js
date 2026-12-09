import sharp from 'sharp';
import { HttpError } from '../middleware/errors.js';
export async function preparePhoto(dataUrl, { maxSize = 1280 } = {}) {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new HttpError(400, 'Choose a JPEG, PNG, or WebP photo.');
  const input = Buffer.from(match[2], 'base64');
  if (input.length > 2 * 1024 * 1024) throw new HttpError(400, 'Choose a photo smaller than 2 MB.');
  try {
    const image = sharp(input, { limitInputPixels: 16_000_000 });
    const metadata = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format)) throw new Error('Unsupported format');
    return await image
      .rotate()
      .resize({ width: maxSize, height: maxSize, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 78 })
      .toBuffer();
  } catch {
    throw new HttpError(
      400,
      'We could not read that photo. Choose a valid JPEG, PNG, or WebP image (up to 16 megapixels).',
    );
  }
}
export async function savePhoto(db, reportId, photo) {
  if (photo)
    await db.execute(
      'INSERT INTO report_photos (report_id,image_data) VALUES (?,?) ON DUPLICATE KEY UPDATE image_data=VALUES(image_data)',
      [reportId, photo],
    );
}
