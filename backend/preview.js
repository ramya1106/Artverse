// Makes the public files of an image with Sharp. The original file is only read, it is never changed.
//   - makePreview: shrunk to about 1000px on the longest side. Premium artworks get the ARTVERSE watermark,
//     free artworks get a clean preview ({ watermark: false }).
//   - makeWatermarkedDownload: the full size, high quality file that visitors get when they download a
//     Premium artwork without paying. It carries the same watermark.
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

// WHERE THE "100 megapixels" LIMIT CAME FROM: this constant (it was a fixed 100_000_000) is passed to Sharp as limitInputPixels
// everywhere a picture is opened. It is our own number, not Sharp's: Sharp's default is 268,402,689 pixels (16383 x 16383,
// the largest size libvips/JPEG/WEBP can address). The limit exists because a file's size says little about its pixels: a
// 100 MB PNG of flat colour can hold 1,000+ megapixels, and decoding that needs several GB of memory ("decompression bomb").
// It is now configurable with MAX_IMAGE_MEGAPIXELS and can never be set above Sharp's own ceiling. See docs/NEW_FEATURES.md.
export const SHARP_PIXEL_CEILING = 268_402_689;
export const DEFAULT_MAX_MEGAPIXELS = 200; // measured, see docs/NEW_FEATURES.md "Ver 6.1 > Large images"
export const resolveMaxPixels = (value) => {
  const mp = Number(value);
  if (value === undefined || value === "" || !Number.isFinite(mp) || mp < 1) return DEFAULT_MAX_MEGAPIXELS * 1e6;
  return Math.min(Math.round(mp * 1e6), SHARP_PIXEL_CEILING);
};
export const MAX_PIXELS = resolveMaxPixels(process.env.MAX_IMAGE_MEGAPIXELS);
export const MAX_MEGAPIXELS_LABEL = MAX_PIXELS === SHARP_PIXEL_CEILING ? "268" : String(Math.round(MAX_PIXELS / 1e6));
const READABLE_FORMATS = ["jpeg", "png", "webp", "gif", "avif", "tiff"];

// Reads the size of the original and checks that it really is an image (the file type sent by the
// browser is not trusted). The size is the way the picture is shown, so a phone photo that is stored
// sideways is reported the right way up.
export const readImage = async (filePath) => {
  let meta;
  try {
    meta = await sharp(filePath, { failOn: "error", limitInputPixels: MAX_PIXELS }).metadata();
  } catch (err) {
    if (/pixel limit/i.test(err.message)) throw new UploadError(413, `This image is too large to process safely. The most is ${MAX_MEGAPIXELS_LABEL} megapixels (about ${Math.floor(Math.sqrt(MAX_PIXELS * 16 / 9))} x ${Math.floor(Math.sqrt(MAX_PIXELS * 9 / 16))} pixels for a 16:9 picture). Please resize it and upload again.`);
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
export const makePreview = async (filePath, { watermark = true } = {}) => {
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
  let image = sharp(shrunk.data);
  if (watermark) image = image.composite([{ input: (await watermarkRow(width)).buffer, gravity: "centre" }]);
  const buffer = await image.webp({ quality: 82 }).toBuffer();
  return { buffer, width, height, originalWidth: original.width, originalHeight: original.height, format: original.format };
};

// Only the watermarked download can be scaled down, never the original (the private original and the clean
// downloads are always the untouched upload). A picture with more pixels than this limit is scaled down, keeping
// its shape. The default of 36 megapixels covers 8K wallpapers (7680x4320 = 33 MP) at full size. Measured here:
// a 36 MP picture needs about 650 MB of memory to watermark, a 98 MP picture about 1.4 GB. On a server with
// 2 GB or more, set DOWNLOAD_MAX_MEGAPIXELS=100 (the upload limit) and no picture is ever scaled down.
const configuredMegapixels = Number(process.env.DOWNLOAD_MAX_MEGAPIXELS);
export const DOWNLOAD_MAX_PIXELS = Number.isFinite(configuredMegapixels) && configuredMegapixels >= 1
  ? Math.min(configuredMegapixels, MAX_PIXELS / 1e6) * 1e6
  : 36_000_000;
export const DOWNLOAD_JPEG_QUALITY = 92;

// The watermarked download: full size, JPEG quality 92 with full colour detail (4:4:4), the same
// ARTVERSE row as the preview, scaled to this picture's width. Returns the file in memory and its size.
export const makeWatermarkedDownload = async (filePath) => {
  const original = await readImage(filePath);
  const scale = Math.min(1, Math.sqrt(DOWNLOAD_MAX_PIXELS / (original.width * original.height)));
  const width = Math.max(1, Math.floor(original.width * scale));
  const height = Math.max(1, Math.floor(original.height * scale));
  const row = await watermarkRow(width);
  try {
    const buffer = await sharp(filePath, { failOn: "error", limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width, height, fit: "fill" })
      .flatten({ background: "#000000" }) // JPEG has no transparency
      .composite([{ input: row.buffer, gravity: "centre" }])
      .jpeg({ quality: DOWNLOAD_JPEG_QUALITY, chromaSubsampling: "4:4:4" })
      .toBuffer();
    return { buffer, width, height };
  } catch {
    throw new UploadError(415, "This file could not be read as an image. Use a JPG, PNG or WEBP file.");
  }
};
