export const photoTypes = 'image/jpeg,image/png,image/webp';

export function readPhoto(file) {
  if (!file?.size || !photoTypes.split(',').includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP photo.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Choose a photo that is 2 MB or smaller.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('We could not open that photo. Choose it again.'));
    reader.readAsDataURL(file);
  });
}
