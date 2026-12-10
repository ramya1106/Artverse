// Puts the ARTVERSE watermark on a Premium video with ffmpeg. The original file is only read.
//
// The watermarked video keeps the size (width x height), the frame rate and the sound of the original.
// The picture is encoded again (a watermark cannot be added without that) with H.264 at CRF 18, which is
// visually the same as the source. The sound is copied, not encoded again.
//
// ffmpeg and ffprobe must be installed on the server (or set FFMPEG_PATH and FFPROBE_PATH). If they are
// missing, a Premium video is REFUSED, so a Premium video is never published without its watermark.
// Free videos never need ffmpeg.

import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
import { watermarkRow } from "./preview.js";
import { UploadError } from "./uploads.js";

export const VIDEO_CRF = 18;
const ENCODE_TIMEOUT_MS = 20 * 60 * 1000;

const ffmpegPath  = () => process.env.FFMPEG_PATH  || "ffmpeg";
const ffprobePath = () => process.env.FFPROBE_PATH || "ffprobe";

// Runs a program without a shell. Resolves with its output, rejects with the end of its error output.
const run = (command, args, { timeoutMs = 60_000 } = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("timeout")); }, timeoutMs);
    child.stdout.on("data", (d) => { if (out.length < 1_000_000) out += d; });
    child.stderr.on("data", (d) => { err = (err + d).slice(-4000); });
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve(out) : reject(new Error(err.trim().split("\n").slice(-3).join(" ") || `exit ${code}`));
    });
  });

export const ffmpegAvailable = async () => {
  try { await run(ffmpegPath(), ["-version"], { timeoutMs: 10_000 }); await run(ffprobePath(), ["-version"], { timeoutMs: 10_000 }); return true; }
  catch { return false; }
};

// The size of the picture as it is shown (a phone video can be stored sideways with a rotation note)
export const probeVideo = async (filePath) => {
  let data;
  try {
    data = JSON.parse(await run(ffprobePath(), [
      "-v", "error", "-select_streams", "v:0",
      "-show_entries", "stream=width,height:stream_side_data=rotation:stream_tags=rotate",
      "-of", "json", filePath,
    ]));
  } catch { throw new UploadError(415, "This file could not be read as a video. Use an MP4 file."); }
  const stream = data.streams?.[0];
  if (!stream?.width || !stream?.height) throw new UploadError(415, "This file does not contain a video picture. Use an MP4 file.");
  const rotation = Math.abs(Number(stream.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? stream.tags?.rotate ?? 0)) % 360;
  const sideways = rotation === 90 || rotation === 270;
  return { width: sideways ? stream.height : stream.width, height: sideways ? stream.width : stream.height };
};

// Makes the watermarked copy as a temporary MP4 file. The caller uploads it and deletes it with removeTemp.
export const makeWatermarkedVideo = async (inputPath) => {
  const { width } = await probeVideo(inputPath);
  const even = Math.max(2, width - (width % 2)); // H.264 needs even sizes
  const row = await watermarkRow(even);
  const id = crypto.randomUUID();
  const dir = os.tmpdir();
  const markPath = path.join(dir, `artverse-wm-${id}.png`);
  const outPath  = path.join(dir, `artverse-wmvideo-${id}.mp4`);
  try {
    await sharp(row.buffer).png().toFile(markPath);
    await run(ffmpegPath(), [
      "-y", "-v", "error", "-i", inputPath, "-i", markPath,
      "-filter_complex", "[0:v]scale=trunc(iw/2)*2:trunc(ih/2)*2[base];[base][1:v]overlay=(W-w)/2:(H-h)/2:format=auto,format=yuv420p[v]",
      "-map", "[v]", "-map", "0:a?",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", String(VIDEO_CRF),
      "-c:a", "copy", "-movflags", "+faststart", "-map_metadata", "-1",
      outPath,
    ], { timeoutMs: ENCODE_TIMEOUT_MS });
  } catch (err) {
    await removeTemp(outPath);
    if (err instanceof UploadError) throw err;
    console.error("ffmpeg could not watermark the video:", err.message);
    throw new UploadError(422, "This video could not be processed. Use a standard MP4 (H.264) file.");
  } finally {
    await removeTemp(markPath);
  }
  return { filePath: outPath };
};

export const removeTemp = (filePath) => fs.promises.unlink(filePath).catch(() => {});
