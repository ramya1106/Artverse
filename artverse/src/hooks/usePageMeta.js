// Sets the browser tab title and the page description for one page, and puts the old ones back when the
// visitor leaves it. The site is one HTML page, so this is how each route gets its own title.
import { useEffect } from 'react';

const usePageMeta = (title, description) => {
  useEffect(() => {
    const previousTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta ? meta.getAttribute('content') : null;
    document.title = title;
    if (meta && description) meta.setAttribute('content', description);
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) meta.setAttribute('content', previousDescription);
    };
  }, [title, description]);
};

export default usePageMeta;
