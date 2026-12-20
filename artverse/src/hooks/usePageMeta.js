// Sets the browser tab title, the page description and (when a path is given) the canonical address and og:url for one page,
// and puts the old ones back when the visitor leaves it. The site is one HTML page, so this is how each route gets its own tags.
// Pages that the server also answers (artworks, wallpaper listings) get the same tags from the server in the HTML itself.
import { useEffect } from 'react';
import { canonicalUrl } from '../utils/seo';

// Sets one tag, creating it when the page does not have it. Returns a function that puts the page back as it was.
const setTag = (selector, tagName, attrs, attrName, value) => {
  let el = document.head.querySelector(selector);
  const created = !el;
  if (created) {
    el = document.createElement(tagName);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  const previous = el.getAttribute(attrName);
  el.setAttribute(attrName, value);
  return () => { if (created) el.remove(); else if (previous !== null) el.setAttribute(attrName, previous); };
};

const usePageMeta = (title, description, path) => {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    const undo = [];
    if (description) {
      undo.push(setTag('meta[name="description"]', 'meta', { name: 'description' }, 'content', description));
      undo.push(setTag('meta[property="og:description"]', 'meta', { property: 'og:description' }, 'content', description));
      undo.push(setTag('meta[name="twitter:description"]', 'meta', { name: 'twitter:description' }, 'content', description));
    }
    undo.push(setTag('meta[property="og:title"]', 'meta', { property: 'og:title' }, 'content', title));
    undo.push(setTag('meta[name="twitter:title"]', 'meta', { name: 'twitter:title' }, 'content', title));
    if (path) {
      const url = canonicalUrl(path);
      undo.push(setTag('link[rel="canonical"]', 'link', { rel: 'canonical' }, 'href', url));
      undo.push(setTag('meta[property="og:url"]', 'meta', { property: 'og:url' }, 'content', url));
    }
    return () => { document.title = previousTitle; undo.reverse().forEach((fn) => fn()); };
  }, [title, description, path]);
};

export default usePageMeta;
