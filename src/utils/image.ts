const MAX_DIMENSION = 900;
const JPEG_QUALITY = 0.82;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image file'));
    img.src = src;
  });
}

/**
 * Resizes and compresses uploaded artwork photos so local IndexedDB storage
 * and JSON backup files stay fast and lightweight.
 */
export async function processArtworkImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('لطفاً یک فایل تصویر معتبر (JPG، PNG یا WebP) انتخاب کنید.');
  }

  const maxRawBytes = 15 * 1024 * 1024;
  if (file.size > maxRawBytes) {
    throw new Error('حجم تصویر نباید بیشتر از ۱۵ مگابایت باشد.');
  }

  const originalDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(originalDataUrl);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    if (width >= height) {
      height = Math.round((height * MAX_DIMENSION) / width);
      width = MAX_DIMENSION;
    } else {
      width = Math.round((width * MAX_DIMENSION) / height);
      height = MAX_DIMENSION;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return originalDataUrl;
  }

  // Paint white background so transparent PNGs compress cleanly to JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  try {
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return originalDataUrl;
  }
}
