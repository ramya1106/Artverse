// Saves the admin's work on a batch in this browser, so a refresh, a crash or an expired login does not lose it.
// Pictures cannot be saved here, but their details can. When the same files are chosen again (same name, size and
// last change) the titles, keywords, categories and approvals come back, and files that were already uploaded
// are recognised. Everything is wrapped in try/catch because storage can be full or blocked.

const KEY = 'artverse_bulk_draft_v1';
const MAX_ENTRIES = 3000;

export const loadDrafts = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
};

// items: the current batch. Entries of files that are no longer in the batch are kept (they may come back after a
// refresh) until the limit is reached, oldest first.
export const saveDrafts = (items) => {
  try {
    const all = loadDrafts();
    const now = Date.now();
    for (const item of items) {
      all[item.fingerprint] = {
        token: item.id, savedAt: now,
        title: item.title, device: item.device, category: item.category, keywords: item.keywords,
        ai: item.ai === 'done' ? 'done' : 'idle', approved: item.approved,
        // set once an upload has been tried, so the server can be asked what happened to it
        submitted: item.upload !== 'idle' || all[item.fingerprint]?.submitted || false,
      };
    }
    const keys = Object.keys(all);
    if (keys.length > MAX_ENTRIES) keys.sort((a, b) => all[a].savedAt - all[b].savedAt).slice(0, keys.length - MAX_ENTRIES).forEach((k) => delete all[k]);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: the work just is not saved */ }
};

export const forgetDrafts = (fingerprints) => {
  try {
    const all = loadDrafts();
    fingerprints.forEach((f) => delete all[f]);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* ignore */ }
};
