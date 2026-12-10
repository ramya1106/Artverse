import { useState, useEffect } from 'react';
import ArtworkCard from '../ArtworkCard';
import PreviewModal from '../PreviewModal';
import useWindowWidth from '../../hooks/useWindowWidth';
import { fetchArtworks } from '../../api';
import { ITEMS_PER_PAGE } from '../../data/artworks';
import {
  GalleryWrapper,
  GalleryMasonry,
  EmptyState,
  EmptyHint,
  EmptyAction,
  Busy,
} from './styledComponents';

const LoadingSkeleton = () => {
  const heights = [220, 300, 180, 260, 340, 200, 260, 290, 220, 300, 180, 240];
  return (
    <GalleryMasonry $cols={6}>
      {heights.map((h, i) => (
        <div
          key={i}
          style={{
            height: h,
            background: '#161616',
            marginBottom: '16px',
            borderRadius: '12px',
            maxWidth: '220px',
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        />
      ))}
    </GalleryMasonry>
  );
};

// Number of masonry columns for the screen width (6 on a laptop)
const getColumnCount = (windowWidth) => {
  if (windowWidth >= 1600)      return 7;
  if (windowWidth >= 1024)      return 6;
  if (windowWidth >= 768)       return 4;
  if (windowWidth >= 480)       return 3;
  return 2;
};

// With adminMode the gallery is the same, but clicking a card opens the admin version of the
// preview modal (stats, edit category, delete) instead of the visitor one.
//
// The server filters, searches and pages: only the 12 artworks of the page being shown are loaded.
// searchQuery is the text being searched for ('' for none).
const Gallery = ({ device, selectedCategory, searchQuery = '', currentPage, onTotalChange, onClearSearch, adminMode = false }) => {
  const [artworks, setArtworks] = useState(null); // null until the first answer
  const [selected, setSelected] = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);
  const [reload,   setReload]   = useState(0); // raised to load the same page again (after an admin edit)
  const windowWidth = useWindowWidth();

  useEffect(() => {
    // An answer that comes late, after the filters changed again, must not replace the newer one
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchArtworks({ device, category: selectedCategory, q: searchQuery, page: currentPage, limit: ITEMS_PER_PAGE }, { signal: controller.signal })
      .then((data) => {
        setArtworks(data.items);
        if (onTotalChange) onTotalChange(data.total);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setError(err.message);
        setLoading(false);
      });
    return () => controller.abort();
    // onTotalChange is left out on purpose so a parent re-render can't trigger another fetch.
  }, [device, selectedCategory, searchQuery, currentPage, reload]);

  // Admin edited the category or the device. Update the card in place, or load the page again if it no
  // longer belongs to the device and category being shown.
  const handleCategoryChange = (updated) => {
    setSelected(updated);
    const stillShown = updated.device === device && (selectedCategory === 'All' || updated.category === selectedCategory);
    if (stillShown) setArtworks((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
    else setReload((n) => n + 1);
  };

  const handleDeleted = () => setReload((n) => n + 1);

  const cols = getColumnCount(windowWidth);

  if (artworks === null && loading) return <GalleryWrapper><LoadingSkeleton /></GalleryWrapper>;

  if (error) {
    return (
      <GalleryWrapper>
        <EmptyState>
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          Failed to load — {error}
        </EmptyState>
      </GalleryWrapper>
    );
  }

  if (!loading && (!artworks || artworks.length === 0)) {
    const searching = searchQuery.trim().length > 0;
    return (
      <GalleryWrapper>
        <EmptyState>
          <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="9" cy="9" r="1.5"/></svg>
          {searching ? `No artworks match “${searchQuery.trim()}”` : 'No artworks found'}
          {searching && (
            <>
              <EmptyHint>Try a shorter word, a character or a title. Your filters ({device}{selectedCategory !== 'All' ? ` · ${selectedCategory}` : ''}) still apply.</EmptyHint>
              {onClearSearch && <EmptyAction onClick={onClearSearch}>Clear search</EmptyAction>}
            </>
          )}
        </EmptyState>
      </GalleryWrapper>
    );
  }

  return (
    <GalleryWrapper>
      <Busy $busy={loading}>
        <GalleryMasonry $cols={cols}>
          {(artworks || []).map((artwork) => (
            <ArtworkCard
              key={artwork._id}
              artwork={artwork}
              onSelect={adminMode ? setSelected : undefined}
            />
          ))}
        </GalleryMasonry>
      </Busy>
      {adminMode && selected && (
        <PreviewModal
          adminMode
          artwork={selected}
          onClose={() => setSelected(null)}
          onCategoryChange={handleCategoryChange}
          onDeleted={handleDeleted}
        />
      )}
    </GalleryWrapper>
  );
};

export default Gallery;
