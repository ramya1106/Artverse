// Shared helpers for the maintenance scripts (reset, verify, staging check).
// These scripts talk to the real database and the real R2 buckets from .env.

import crypto from "crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

export const sha256 = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");

// Very small argument reader: --apply, --limit 3, --id abc
export const parseArgs = (argv = process.argv.slice(2)) => {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) args[key] = true;
    else { args[key] = next; i++; }
  }
  return args;
};

export const connectDb = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  return mongoose.connection.db;
};

export const databaseName = () => (process.env.MONGO_URI || "").split("?")[0].split("/").pop();

// Plain HTTP reads used to download files and to check what a URL gives back
export const httpGet = async (url, headers = {}) => {
  const res = await fetch(url, { headers, redirect: "follow" });
  const body = Buffer.from(await res.arrayBuffer());
  return { status: res.status, contentType: res.headers.get("content-type") || "", headers: res.headers, body };
};

export const closeDb = () => mongoose.disconnect();
