// Shows artworks in the balanced, editorial layout (see utils/balancedLayout.js). Used by the Gallery and
// by Latest Drops. It measures its own width, works out where every tile goes, and places each ArtworkCard
// at that spot. The cards are keyed by artwork, so a resize moves them without reloading them (an open
// preview stays open). The cards, their previews, stats and clicks are the same ones as before.
import { useState, useLayoutEffect, useRef, useMemo } from 'react';
import ArtworkCard from '../ArtworkCard';
import { computeLayout, layoutSettingsFor } from '../../utils/balancedLayout';
import { computeLatestLayout } from '../../utils/latestLayout';
import { Grid, Tile } from './styledComponents';

// ArtworkCard shows nothing for a broken record, so those are left out here too (they would leave a hole)
const isShowable = (artwork) => !!(artwork && artwork.imageURL && artwork.mediaType !== undefined);

const BalancedGrid = ({ artworks, onSelect, variant, columns }) => {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  // Measure before the first paint so there is no flash of a wrong layout, then follow every size change
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => {
    const shown = (artworks || []).filter(isShowable);
    return variant === 'latest' ? computeLatestLayout(shown, width) : computeLayout(shown, width, columns && width >= 960 ? { ...layoutSettingsFor(width), exactPerRow: columns } : undefined);
  }, [artworks, width, variant, columns]);

  return (
    <Grid ref={ref} style={{ height: layout.height }}>
      {layout.tiles.map((tile) => (
        <Tile key={tile.artwork._id} style={{ left: tile.x, top: tile.y, width: tile.width, height: tile.height }}>
          <ArtworkCard artwork={tile.artwork} onSelect={onSelect} fill />
        </Tile>
      ))}
    </Grid>
  );
};

export default BalancedGrid;
