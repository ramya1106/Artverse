// One artwork tile in the masonry grid.
// Clicking it opens the preview modal, where the download and payment happens.
// Pass onSelect to handle the click yourself (the admin gallery does this).

import { useState, useEffect, useCallback } from 'react';
import { formatCompact } from '../../utils/formatCount';
import PreviewModal from '../PreviewModal';
import { usePricing } from '../../context/PricingContext';
import { artworkPath } from '../../utils/shareLink';
import { artworkAlt } from '../../utils/seo';
import ShareButton from '../ShareButton';
import {
  CardWrapper,
  CardImage,
  CardVideo,
  CardImagePlaceholder,
  CardOverlay,
  VideoPlayIndicator,
  StatsOverlay,
  StatItem,
  PriceTag,
} from './styledComponents';

// Stops right click on the media (a small deterrent only, it can't really prevent saving)
const blockContext = (e) => e.preventDefault();

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" />
  </svg>
);
const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 20h16" />
  </svg>
);

// Holds the image or video. The padding-bottom trick reserves the right height before the
// file loads, so the grid does not jump around. With fill the balanced grid has already given the
// card its exact box, so the frame simply fills it (and the picture is covered, never stretched).
const CardFrame = ({ artwork, stats, onClick, fill, shareable }) => {
  const [loaded, setLoaded] = useState(false);

  const aspectPct = artwork.height && artwork.width
    ? `${(artwork.height / artwork.width) * 100}%`
    : '133%'; // default 3:4

  const isVideo = artwork.mediaType === 'video';
  const { priceOf } = usePricing();
  const price = priceOf(artwork); // this visitor's price from the server (own custom price included), null when free

  return (
    <div
      style={fill
        ? { position: 'relative', width: '100%', height: '100%', cursor: 'pointer' }
        : { position: 'relative', width: '100%', paddingBottom: aspectPct, cursor: 'pointer' }}
      onClick={onClick}
    >
      <CardImagePlaceholder style={{ opacity: loaded ? 0 : 1 }} />

      {isVideo ? (
        <>
          <CardVideo
            src={artwork.imageURL}
            autoPlay
            muted
            loop
            playsInline
            $loaded={loaded}
            aria-label={artworkAlt(artwork)}
            onCanPlay={() => setLoaded(true)}
            onContextMenu={blockContext}
          />
          <VideoPlayIndicator>VIDEO</VideoPlayIndicator>
        </>
      ) : (
        <CardImage
          src={artwork.imageURL}
          alt={artworkAlt(artwork)}
          className={loaded ? 'loaded' : ''}
          $cover={fill}
          onLoad={() => setLoaded(true)}
          onContextMenu={blockContext}
          draggable={false}
        />
      )}

      {/* A real link to the artwork's own page, so search engines can follow it from the gallery. A plain click still opens the
          preview exactly as before (the click goes on to the card), and ctrl/cmd/middle click opens the artwork page in a new tab. */}
      {shareable && (
        <a
          href={artworkPath(artwork)}
          aria-label={artworkAlt(artwork)}
          draggable={false}
          style={{ position: 'absolute', inset: 0 }}
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) e.stopPropagation(); else e.preventDefault(); }}
        />
      )}

      {price && <PriceTag>{price.formatted}</PriceTag>}

      {/* Visitors can share any artwork. The admin gallery (onSelect) has its own controls in the edit window. */}
      {shareable && <ShareButton artwork={artwork} variant="card" />}

      {/* dark tint on hover, shows the card is clickable */}
      <CardOverlay />

      <StatsOverlay title={`${stats.views.toLocaleString()} views · ${stats.downloads.toLocaleString()} downloads`}>
        <StatItem aria-label={`${stats.views} views`}><EyeIcon />{formatCompact(stats.views)}</StatItem>
        <StatItem aria-label={`${stats.downloads} downloads`}><DownloadIcon />{formatCompact(stats.downloads)}</StatItem>
      </StatsOverlay>
    </div>
  );
};

const ArtworkCard = ({ artwork, onSelect, fill = false }) => {
  const [modalOpen, setModalOpen] = useState(false);
  // The numbers come from the server with the artwork. After a view or a download the server answers with
  // the new number and it is shown here, so the card does not have to be reloaded.
  const [stats, setStats] = useState({ views: artwork?.views || 0, downloads: artwork?.downloads || 0 });
  useEffect(() => {
    setStats({ views: artwork?.views || 0, downloads: artwork?.downloads || 0 });
  }, [artwork?.views, artwork?.downloads]);
  const handleStatsChange = useCallback((next) => setStats((prev) => ({ ...prev, ...next })), []);

  // Skip broken records instead of crashing the whole grid
  if (!artwork || !artwork.imageURL || artwork.mediaType === undefined) return null;

  return (
    <>
      <CardWrapper onContextMenu={blockContext} $fill={fill}>
        <CardFrame
          artwork={artwork}
          stats={stats}
          fill={fill}
          shareable={!onSelect}
          onClick={() => (onSelect ? onSelect(artwork) : setModalOpen(true))}
        />
      </CardWrapper>

      {modalOpen && (
        <PreviewModal
          artwork={artwork}
          onClose={() => setModalOpen(false)}
          onStatsChange={handleStatsChange}
        />
      )}
    </>
  );
};

export default ArtworkCard;
