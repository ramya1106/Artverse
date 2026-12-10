// All backend calls live in this file.
//
// In development the paths start with /artverse and Vite's proxy (vite.config.js) forwards them
// to the backend. When the website and backend are on different domains in production, set
// VITE_API_URL (for example https://api.mysite.com) before building.
import { getVisitorId } from './utils/visitorId';

export const API_BASE = import.meta.env.VITE_API_URL || '';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Runs a request and returns the JSON. If the server says no, it throws an Error with the
// server's message (or the fallback text) and keeps the status code on error.status.
const request = async (path, options = {}, fallbackMsg = 'Request failed') => {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, options);
  } catch {
    // fetch only throws when no answer came back at all, for example the connection dropped
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // A server or proxy that refuses a big upload by itself does not send our JSON
    const tooLarge = res.status === 413 ? 'The file is too large for the server to accept.' : null;
    const error = new Error(body.error || tooLarge || fallbackMsg);
    error.status = res.status;
    throw error;
  }
  return res.json();
};

// Admin token

// sessionStorage keeps the login after a page refresh but clears it when the tab is closed.
const TOKEN_KEY = 'artverse_admin_token';
export const getAdminToken   = () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setAdminToken   = (t) => { try { sessionStorage.setItem(TOKEN_KEY, t); } catch { /* storage can be blocked, ignore */ } };
export const clearAdminToken = () => { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage can be blocked, ignore */ } };

// AuthContext sets this so any admin request that gets a 401 can log the admin out.
let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

// Same as request, but sends the admin token.
const adminRequest = async (path, options = {}, fallbackMsg) => {
  const token = getAdminToken();
  const headers = token ? { ...options.headers, Authorization: `Bearer ${token}` } : options.headers;
  try {
    return await request(path, { ...options, headers }, fallbackMsg);
  } catch (err) {
    if (err.status === 401) onUnauthorized();
    throw err;
  }
};

export const loginAdmin = (username, password) =>
  request('/artverse/admin/login', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ username, password }),
  }, 'Login failed'); // returns { token }

export const checkAdminSession = () =>
  adminRequest('/artverse/admin/me', {}, 'Session invalid');

// Public gallery data

// One page of the gallery. The server does the filtering, the search and the paging, so only the artworks
// of this page are sent. Takes { device, category, q, page, limit } and returns
// { items, total, page, limit, totalPages }. category is a subcategory or 'All'.
export const fetchArtworks = ({ device, category, q, page, limit } = {}, { signal } = {}) => {
  const params = new URLSearchParams();
  if (device) params.set('device', device);
  if (category && category !== 'All') params.set('category', category);
  if (q && q.trim()) params.set('q', q.trim());
  if (page) params.set('page', String(page));
  if (limit) params.set('limit', String(limit));
  return request(`/artverse/artworks?${params}`, { signal }, 'Failed to fetch gallery');
};

// Tells the server a visitor opened an artwork. The server decides if it counts (once per visitor per 10
// minutes, never for robots or the admin), the browser can not send a number. The anonymous visitor id of
// this browser profile is sent so shared computers with different browsers or profiles count separately. It is never retried. If the
// admin is logged in in this browser, the token is sent so the server can leave admin views out.
export const recordArtworkView = async (artworkId) => {
  const token = getAdminToken();
  try {
    const res = await fetch(`${API_BASE}/artverse/gallery/${artworkId}/view`, {
      method: 'POST',
      keepalive: true,
      headers: { 'X-Visitor-Id': getVisitorId(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    return res.ok ? await res.json() : null; // { counted, views }
  } catch {
    return null;
  }
};

// device is optional ('Mobile' or 'Desktop'), without it every artwork is returned
const deviceQuery = (device) => (device ? `?device=${encodeURIComponent(device)}` : '');

export const fetchGallery = (device) =>
  request(`/artverse/gallery${deviceQuery(device)}`, {}, 'Failed to fetch gallery');

export const fetchGalleryByCategory = (category, device) =>
  request(`/artverse/gallery/${encodeURIComponent(category)}${deviceQuery(device)}`, {}, 'Failed to fetch gallery');

export const fetchLatest = () =>
  request('/artverse/latest', {}, 'Failed to fetch latest');

export const fetchStats = () =>
  request('/artverse/stats', {}, 'Failed to fetch stats');

// Used only to show prices. The server sets the real price when the order is created.
export const fetchPricing = () =>
  request('/artverse/pricing', {}, 'Failed to fetch pricing');

// Admin actions

// Takes (file, { category, device, width, height, title, keywords }) or a ready made FormData.
// width and height are only needed for videos, the browser measures them. title and keywords are optional,
// keywords is a list of words.
export const uploadArtwork = (fileOrFormData, details = {}) => {
  let formData = fileOrFormData;
  if (!(fileOrFormData instanceof FormData)) {
    formData = new FormData();
    formData.append('image', fileOrFormData); // the name must match upload.single("image") in the backend
    formData.append('category', details.category);
    formData.append('device', details.device);
    if (details.title) formData.append('title', details.title);
    if (details.keywords && details.keywords.length) formData.append('keywords', JSON.stringify(details.keywords));
    if (details.width && details.height) {
      formData.append('width', details.width);
      formData.append('height', details.height);
    }
  }
  // No Content-Type here, the browser adds it with the multipart boundary.
  return adminRequest('/artverse/upload', { method: 'POST', body: formData }, 'Upload failed');
};

// changes is { category } and/or { device }
export const updateArtwork = (id, changes) =>
  adminRequest(`/artverse/admin/gallery/${id}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(changes),
  }, 'Failed to update the artwork');

export const deleteArtwork = (id) =>
  adminRequest(`/artverse/admin/gallery/${id}`, { method: 'DELETE' }, 'Failed to delete artwork');

export const fetchArtworkStats = (id) =>
  adminRequest(`/artverse/admin/artwork-stats/${id}`, {}, 'Failed to load artwork stats');

export const fetchRevenue = () =>
  adminRequest('/artverse/admin/revenue', {}, 'Failed to load revenue');

export const updateFollowers = (count) =>
  adminRequest('/artverse/stats/followers', {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify({ instagramFollowers: count }),
  }, 'Failed to update followers');

// Downloads

// Asks the backend for a download link. The backend decides what the visitor may have and counts the
// download. Without a paymentId a Premium artwork gives its WATERMARKED copy ({ watermarked: true }). With
// a paymentId the backend checks its own payment record every time and gives the clean original.
// Returns { url, expiresAt, counted, watermarked, downloads }.
export const requestDownloadLink = (artworkId, paymentId) =>
  request(`/artverse/download/${artworkId}`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(paymentId ? { razorpay_payment_id: paymentId } : {}),
  }, 'Download failed');

// Razorpay payment
//
// How a paid download works:
//   1. createRazorpayOrder: the backend makes the order and sends back { id, amount, currency, key }
//   2. The user pays in the Razorpay popup
//   3. verifyRazorpayPayment: the backend checks the signature and sends back { success, paymentId }
//   4. The file is downloaded only after step 3 succeeds

// No amount is sent, the server decides the price from the artwork's category.
export const createRazorpayOrder = (artworkId) =>
  request('/artverse/payment/order', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ artworkId }),
  }, 'Failed to create payment order');

export const verifyRazorpayPayment = ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) =>
  request('/artverse/payment/verify', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ razorpay_order_id, razorpay_payment_id, razorpay_signature }),
  }, 'Payment verification failed');
