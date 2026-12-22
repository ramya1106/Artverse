// How big an uploaded file may be. Keep these the same as MAX_IMAGE_BYTES and MAX_VIDEO_BYTES in
// backend/uploads.js, the backend checks the same limits again.
// A "MB" here is what a file explorer shows (1024 x 1024 bytes), so a file shown as 100 MB is accepted.
const MB = 1024 * 1024;

export const MAX_IMAGE_MB = 100;
export const MAX_VIDEO_MB = 100;
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * MB;
export const MAX_VIDEO_BYTES = MAX_VIDEO_MB * MB;

// Rounded up, so a file that is over the limit never shows the same number as the limit
export const formatFileSize = (bytes) => `${(Math.ceil((bytes / MB) * 10) / 10).toFixed(1)} MB`;
