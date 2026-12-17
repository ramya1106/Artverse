// Browser picture helpers for the review screen. A big batch can have hundreds of files of many megabytes, so the
// screen never shows the originals: it shows small thumbnails made here, and the AI gets a 1024px copy.

const decode = async (file) => {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* fall back below */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This image could not be read.'));
      el.src = url;
    });
    return { width: img.naturalWidth, height: img.naturalHeight, source: img, close() {} };
  } finally {
    URL.revokeObjectURL(url);
  }
};

const toBlob = (canvas, quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the picture.'))), 'image/jpeg', quality));

// Draws the picture scaled to at most `max` pixels on the longest side. The decoded picture is released at once.
const scaled = async (file, max, quality) => {
  const bitmap = await decode(file);
  try {
    const width = bitmap.width, height = bitmap.height;
    const scale = Math.min(1, max / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap.source || bitmap, 0, 0, canvas.width, canvas.height);
    return { blob: await toBlob(canvas, quality), width, height };
  } finally {
    bitmap.close?.();
  }
};

// { thumbUrl, width, height } where width and height are those of the real file
export const makeThumbnail = async (file) => {
  const { blob, width, height } = await scaled(file, 360, 0.8);
  return { thumbUrl: URL.createObjectURL(blob), width, height };
};

// The small copy sent for AI analysis
export const makeAnalysisBlob = async (file) => (await scaled(file, 1024, 0.85)).blob;
