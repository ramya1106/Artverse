// Older artworks were uploaded to Cloudinary before the move to R2. Their pictures and videos keep
// working because their saved addresses still point to Cloudinary, nothing here is needed for that.
//
// This file is only for the full size originals that were stored privately in Cloudinary. A download
// link for them has to be signed, and this makes the same link the Cloudinary package used to make,
// without needing the package. Needs CLOUD_NAME, API_KEY and API_SECRET in .env.
//
// Delete this file (and the legacy lines in media.js) once no artwork with an originalPublicId is left.

import crypto from "crypto";

export const legacyDownloadUrl = ({ publicId, format, seconds = 300, nowSeconds = Math.floor(Date.now() / 1000) }) => {
  const { CLOUD_NAME, API_KEY, API_SECRET } = process.env;
  if (!CLOUD_NAME || !API_KEY || !API_SECRET)
    throw new Error("This artwork is still stored in Cloudinary, but CLOUD_NAME, API_KEY and API_SECRET are not set.");

  const expiresAt = nowSeconds + seconds;
  const params = { attachment: true, expires_at: expiresAt, format, public_id: publicId, timestamp: nowSeconds, type: "authenticated" };
  // Cloudinary's signature: the parameters sorted by name, joined with &, plus the secret, hashed with SHA-1
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  const signature = crypto.createHash("sha1").update(toSign + API_SECRET).digest("hex");
  const query = new URLSearchParams({ ...params, api_key: API_KEY, signature });
  return { url: `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/download?${query}`, expiresAt };
};
