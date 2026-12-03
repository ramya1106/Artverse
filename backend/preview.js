// Makes the public preview of an image: shrunk to about 1000px on the longest side, with the ARTVERSE
// watermark, using Sharp. The original file is only read, it is never changed.
//
// The watermark is one horizontal row of ARTVERSE in the middle of the picture, white and see-through,
// about half as wide as the picture, with a faint dark shadow so it still shows on light pictures.
// It is not repeated over the whole image.

import sharp from "sharp";
import { fileURLToPath } from "url";
import { UploadError } from "./uploads.js";

export const PREVIEW_SIZE = 1000;      // longest side of the preview in pixels
const WATERMARK_TEXT = "ARTVERSE";
const ROW_SHARE = 0.5;                 // the row covers about half of the preview's width
const MAX_REPEATS = 3;                 // ARTVERSE is shown 1 to 3 times in the row. Set to 1 for a single mark.
const MIN_TILE_WIDTH = 160;            // a mark narrower than this is hard to read, so narrow pictures get fewer
const GAP_SHARE = 0.5;                 // space between two marks, as a share of one mark's width
const WHITE_OPACITY = 68;              // percent
const SHADOW_OPACITY = 30;             // percent

// The font is part of the project, so the text looks the same on every server, with or without system fonts.
// Poppins SemiBold, SIL Open Font License (see assets/fonts/OFL.txt).
const FONT_FILE = fileURLToPath(new URL("./assets/fonts/Poppins-SemiBold.ttf", import.meta.url));

// Pictures are processed one at a time and never cached, an upload is rare and the files are big
sharp.cache(false);
sharp.concurrency(2);

// A picture with more pixels than this is refused. A decoded 100 megapixel picture needs hundreds of MB of memory.
const MAX_PIXELS = 100_000_000;
const READABLE_FORMATS = ["jpeg", "png", "webp", "gif", "avif", "tiff"];

// Reads the size of the original and checks that it really is an image (the file type sent by the
// browser is not trusted). The size is the way the picture is shown, so a phone photo that is stored
// sideways is reported the right way up.
export const readImage = async (filePath) => {
  let meta;
  try {
    meta = await sharp(filePath, { failOn: "error", limitInputPixels: MAX_PIXELS }).metadata();
  } catch (err) {
    if (/pixel limit/i.test(err.message)) throw new UploadError(413, "This image has too many pixels. The most is 100 megapixels.");
    throw new UploadError(415, "This file could not be read as an image. Use a JPG, PNG or WEBP file.");
  }
  if (!READABLE_FORMATS.includes(meta.format) || !meta.width || !meta.height)
    throw new UploadError(415, "This image type is not supported. Use a JPG, PNG or WEBP file.");
  const sideways = meta.orientation >= 5; // EXIF orientations 5 to 8 turn the picture by 90 degrees
  return { width: sideways ? meta.height : meta.width, height: sideways ? meta.width : meta.height, format: meta.format };
};

// One "ARTVERSE" as a see-through picture, white and in a dark version for the shadow
const renderText = (color, opacity, width) =>
  sharp({
    text: {
      text: `<span foreground="${color}" alpha="${opacity}%" letter_spacing="3072">${WATERMARK_TEXT}</span>`,
      font: "Poppins SemiBold",
      fontfile: FONT_FILE,
      rgba: true,
      dpi: 300, // drawn big and then shrunk, which keeps the edges clean
    },
  }).resize({ width }).png().toBuffer();

// The row of watermarks for a preview that is previewWidth pixels wide
export const watermarkRow = async (previewWidth) => {
  const rowWidth = Math.round(previewWidth * ROW_SHARE);
  const repeats = Math.max(1, Math.min(MAX_REPEATS, Math.round(rowWidth / MIN_TILE_WIDTH)));
  const tileWidth = Math.round(rowWidth / (repeats + (repeats - 1) * GAP_SHARE));
  const step = Math.round(tileWidth * (1 + GAP_SHARE));

  const white = await renderText("#ffffff", WHITE_OPACITY, tileWidth);
  const shadow = await renderText("#000000", SHADOW_OPACITY, tileWidth);
  const { height: tileHeight } = await sharp(white).metadata();
  const offset = Math.max(1, Math.round(tileHeight * 0.06)); // how far the shadow sits behind the text

  const layers = [];
  for (let i = 0; i < repeats; i++) {
    layers.push({ input: shadow, left: i * step + offset, top: offset });
    layers.push({ input: white, left: i * step, top: 0 });
  }
  const width = step * (repeats - 1) + tileWidth + offset;
  const height = tileHeight + offset;
  const buffer = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers).png().toBuffer();
  return { buffer, width, height, repeats, rowWidth };
};

// Returns the finished preview as a WEBP file in memory (a 1000px picture is small), and its size.
export const makePreview = async (filePath) => {
  const original = await readImage(filePath);
  let shrunk;
  try {
    shrunk = await sharp(filePath, { failOn: "error", limitInputPixels: MAX_PIXELS })
      .rotate() // turns phone photos the right way up, the preview has no EXIF data
      .resize({ width: PREVIEW_SIZE, height: PREVIEW_SIZE, fit: "inside", withoutEnlargement: true })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new UploadError(415, "This file could not be read as an image. Use a JPG, PNG or WEBP file.");
  }
  const { width, height } = shrunk.info;
  const row = await watermarkRow(width);
  const buffer = await sharp(shrunk.data)
    .composite([{ input: row.buffer, gravity: "centre" }])
    .webp({ quality: 82 })
    .toBuffer();
  return { buffer, width, height, originalWidth: original.width, originalHeight: original.height, format: original.format };
};
