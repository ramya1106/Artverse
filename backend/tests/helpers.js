// Shared setup for the backend tests.
//
// These tests start the real server and use a real database, so they REFUSE to run unless
// MONGO_URI points to a database whose name ends with "_test". Never point them at live data.
//
// Run with:  MONGO_URI="mongodb://127.0.0.1:27017/artverse_test" npm test
//
// Cloudinary and Razorpay are never called. Cloudinary is replaced by fakes.

import http from "node:http";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

const dbName = (process.env.MONGO_URI || "").split("?")[0].split("/").pop();
if (!dbName.endsWith("_test")) {
  console.error('Refusing to run: MONGO_URI must point to a database whose name ends with "_test".');
  process.exit(1);
}

export const PORT = 8123;
export const BASE = `http://127.0.0.1:${PORT}`;
const PASSWORD = "test-password-123";

Object.assign(process.env, {
  PORT: String(PORT),
  ADMIN_USERNAME: "admin",
  ADMIN_PASSWORD_HASH: bcrypt.hashSync(PASSWORD, 4),
  JWT_SECRET: "test-jwt-secret",
  RAZORPAY_KEY_ID: "rzp_test_x",
  RAZORPAY_KEY_SECRET: "test-razorpay-secret",
  // R2 settings. Links are signed on this machine, nothing is ever sent to R2 by the tests.
  R2_ACCOUNT_ID: "testaccount",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
  R2_BUCKET_ORIGINALS: "artverse-originals",
  R2_BUCKET_PUBLIC: "artverse-public",
  R2_PUBLIC_URL: "https://media.example.test",
  // Only used to check that artworks stored in Cloudinary before the move still get a download link
  CLOUD_NAME: "democloud",
  API_KEY: "123456",
  API_SECRET: "test-cloudinary-secret",
  RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
  CLIENT_ORIGIN: "http://localhost:5173",
  TRUST_PROXY: "1", // lets the tests pretend to be different visitors with X-Forwarded-For
});

// Start the real server once for the whole test run
export const startServer = async () => {
  await import("../index.js");
  for (let i = 0; i < 60; i++) {
    if (mongoose.connection.readyState === 1) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  // The server builds its indexes in the background, wait until they exist
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
};

// Close the server and the database connection so the test run can finish
export const stopServer = async () => {
  const { server } = await import("../index.js");
  await new Promise((resolve) => server.close(resolve));
  server.closeAllConnections?.();
  await mongoose.disconnect();
};

export const adminToken = async () => {
  const res = await fetch(`${BASE}/artverse/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: PASSWORD }),
  });
  return (await res.json()).token;
};

export const db = () => mongoose.connection.db;
export const oid = () => new mongoose.Types.ObjectId();
export { mongoose };

export const clearAll = async () => {
  for (const name of ["gallery", "download", "payments", "stats"]) await db().collection(name).deleteMany({});
};

export const api = async (path, { method = "GET", token, body, form, headers = {} } = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json };
};

// Sends a multipart upload of "size" bytes without ever holding the file in memory, so even a 100 MB
// upload can be tested with small memory. The bytes are zeros. abortAfter stops the request half way.
export const streamUpload = ({ token, filename = "a.png", mimetype = "image/png", size, category = "Top", device = "Mobile", abortAfter, field = "image" }) =>
  new Promise((resolve, reject) => {
    const boundary = "----artverse" + Math.random().toString(16).slice(2);
    const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: ${mimetype}\r\n\r\n`);
    const tail = Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="category"\r\n\r\n${category}\r\n--${boundary}\r\nContent-Disposition: form-data; name="device"\r\n\r\n${device}\r\n--${boundary}--\r\n`);
    const req = http.request({
      host: "127.0.0.1", port: PORT, path: "/artverse/upload", method: "POST",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}`, "Content-Length": head.length + size + tail.length, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    }, (res) => {
      const parts = [];
      res.on("data", (c) => parts.push(c));
      res.on("end", () => { let json = null; try { json = JSON.parse(Buffer.concat(parts).toString()); } catch { /* not json */ } resolve({ status: res.statusCode, json }); });
    });
    req.on("error", (err) => (abortAfter ? resolve({ aborted: true }) : reject(err)));
    const piece = Buffer.alloc(1024 * 1024);
    let sent = 0;
    req.write(head);
    const pump = () => {
      while (sent < size) {
        if (abortAfter !== undefined && sent >= abortAfter) { setTimeout(() => req.destroy(), 20); return; }
        const n = Math.min(piece.length, size - sent);
        sent += n;
        if (!req.write(n === piece.length ? piece : piece.subarray(0, n))) return req.once("drain", pump);
      }
      req.end(tail);
    };
    pump();
  });

export const imageForm = (category = "Top", device = "Mobile") => {
  const form = new FormData();
  form.append("image", new Blob([Buffer.from("fake image bytes")], { type: "image/png" }), "a.png");
  form.append("category", category);
  form.append("device", device);
  return form;
};
export const videoForm = () => {
  const form = new FormData();
  form.append("image", new Blob([Buffer.from("fake video bytes")], { type: "video/mp4" }), "a.mp4");
  form.append("device", "Mobile");
  return form;
};
