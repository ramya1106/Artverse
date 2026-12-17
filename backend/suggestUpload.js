// Receives the small picture the review screen sends for AI keyword suggestions.
//
// The browser sends a shrunk copy (about 1024px, a few hundred KB), never the original. It is kept in memory
// (never written to disk, never stored in R2), checked with Sharp, and made into a JPEG of at most 1024px so the
// AI always gets a small, valid picture whatever was sent.

import multer from "multer";
import sharp from "sharp";

export const MAX_SUGGEST_BYTES = 4 * 1024 * 1024;
export const SUGGEST_SIZE = 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SUGGEST_BYTES, files: 1, fields: 8, fieldSize: 8192 },
  fileFilter: (req, file, cb) => (file.mimetype.startsWith("image/") ? cb(null, true) : cb(new Error("NOT_IMAGE"), false)),
});

// Express middleware. Problems are answered as JSON here.
export const receiveSuggestImage = (req, res, next) => {
  upload.single("image")(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "The picture sent for analysis is too large." });
    if (err.message === "NOT_IMAGE") return res.status(415).json({ error: "Only pictures can be analysed." });
    res.status(400).json({ error: "The analysis request was not valid." });
  });
};

// Checks the picture and returns { buffer, mime } as a JPEG of at most SUGGEST_SIZE pixels. Throws a plain Error
// with a message that can be shown when the bytes are not a picture.
export const normalizeForAi = async (buffer) => {
  try {
    const out = await sharp(buffer, { failOn: "error", limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: SUGGEST_SIZE, height: SUGGEST_SIZE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#000000" })
      .jpeg({ quality: 85 })
      .toBuffer();
    return { buffer: out, mime: "image/jpeg" };
  } catch {
    throw new Error("This picture could not be read for analysis.");
  }
};
