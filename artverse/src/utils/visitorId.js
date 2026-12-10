// A random anonymous id for this browser profile. It is made once and kept in localStorage, so it is
// different for every browser (Chrome, Opera) and every Chrome profile, even on one shared computer.
// It holds no personal data, is not linked to any account, and is only sent to our own server, which
// saves just a hash of it. If storage is blocked, one id lasts for this page load only.
const KEY = 'artverse_visitor_id';

const makeId = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

let memoryId = null;

export const getVisitorId = () => {
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !/^[A-Za-z0-9-]{16,64}$/.test(id)) {
      id = makeId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    if (!memoryId) memoryId = makeId();
    return memoryId;
  }
};
