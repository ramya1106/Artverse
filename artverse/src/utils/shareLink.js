// The public link of an artwork. It is made with the WEBSITE's own address (window.location.origin), so it is the address
// people see in the browser, and it is the one the host forwards to the server for social previews (see docs/NEW_FEATURES.md).
export const artworkPath = (artwork) => `/artwork/${artwork.ref || artwork._id}`;
export const artworkUrl = (artwork, origin = typeof window !== 'undefined' ? window.location.origin : '') => `${origin}${artworkPath(artwork)}`;

// Copies text. Falls back to a hidden textarea for browsers or pages where the clipboard API is not allowed.
// Resolves true when copied, false when the browser refused (the caller then shows the link to copy by hand).
export const copyText = async (text) => {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through to the old way */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch { return false; }
};

// Opens the phone's own share sheet when there is one (WhatsApp, Instagram, LinkedIn ...). Returns 'shared', 'cancelled'
// or 'unsupported' (the caller then copies the link instead).
export const shareLink = async ({ title, text, url }) => {
  if (typeof navigator === 'undefined' || !navigator.share) return 'unsupported';
  try { await navigator.share({ title, ...(text ? { text } : {}), url }); return 'shared'; } catch (err) { return err?.name === 'AbortError' ? 'cancelled' : 'unsupported'; }
};

// ONE way to share an artwork, used by the cards, the preview window, the artwork page and the admin window.
// It always uses the artwork's permanent link (artworkUrl), never a new kind of address. Native share where the browser
// has it, otherwise the link is copied. Resolves { status: 'shared' | 'cancelled' | 'copied' | 'manual', url }.
// 'manual' means even copying was refused, so the caller shows the link for the person to copy by hand.
export const shareArtwork = async (artwork, origin) => {
  const url = artworkUrl(artwork, origin);
  const name = (artwork.title || '').trim();
  const outcome = await shareLink({ title: name ? `${name} | Artverse` : 'Artverse artwork', text: name ? `${name} on Artverse` : 'Take a look at this artwork on Artverse', url });
  if (outcome === 'shared' || outcome === 'cancelled') return { status: outcome, url };
  return { status: (await copyText(url)) ? 'copied' : 'manual', url };
};
