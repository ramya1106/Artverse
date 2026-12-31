// DEVELOPMENT ONLY. A small switcher for trying the seasonal themes on your own computer (npm run dev).
// It is never part of the production build, so visitors can not see it and the live theme can not be changed from it.
import { useState } from 'react';
import { THEME_IDS, THEME_LABELS, ACTIVE_THEME } from '../themeConfig';
import { PREVIEW_KEY } from '../previewLogic';

const choose = (id) => {
  try {
    if (id === null) sessionStorage.removeItem(PREVIEW_KEY); else sessionStorage.setItem(PREVIEW_KEY, id);
    const url = new URL(window.location.href);
    url.searchParams.delete('theme');
    window.history.replaceState(null, '', url);
  } catch { /* ignore */ }
  window.dispatchEvent(new Event('artverse-theme-preview'));
};

const box = { position: 'fixed', left: '50%', bottom: 10, transform: 'translateX(-50%)', zIndex: 2147482000, font: '11px/1.3 monospace', color: '#eee' };
const pill = { background: '#222d', border: '1px solid #555', borderRadius: 999, padding: '6px 12px', cursor: 'pointer', color: '#eee', font: 'inherit', backdropFilter: 'blur(6px)' };

const ThemePreviewPanel = ({ current, previewing }) => {
  const [open, setOpen] = useState(false);
  return (
    <div style={box} data-no-fx>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6, background: '#111e', border: '1px solid #444', borderRadius: 10, padding: 8 }}>
          {THEME_IDS.map((id) => (
            <button key={id} style={{ ...pill, background: id === current ? '#c0392b' : '#222d' }} onClick={() => choose(id)}>
              {THEME_LABELS[id]}{id === ACTIVE_THEME ? ' (live)' : ''}
            </button>
          ))}
          <button style={pill} onClick={() => choose(null)}>Back to the live theme</button>
        </div>
      )}
      <button style={pill} onClick={() => setOpen((o) => !o)}>
        {previewing ? 'PREVIEW' : 'live'}: {THEME_LABELS[current]} ▴
      </button>
    </div>
  );
};

export default ThemePreviewPanel;
