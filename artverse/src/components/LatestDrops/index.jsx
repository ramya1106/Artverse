import { useState, useEffect } from 'react';
import BalancedGrid from '../BalancedGrid';
import { fetchLatest } from '../../api';
import {
  DropsSection,
  SectionHeader,
  SectionEyebrow,
  SectionTitle,
  SectionSub,
} from './styledComponents';

const LatestDrops = () => {
  const [artworks, setArtworks] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await fetchLatest();
        setArtworks(data);
      } catch (err) {
        console.error('Latest drops failed:', err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || artworks.length === 0) return null;

  return (
    <DropsSection>
      <SectionHeader>
        <div>
          <SectionEyebrow>Just Arrived</SectionEyebrow>
          <SectionTitle>Latest Drops</SectionTitle>
        </div>
      </SectionHeader>

      <BalancedGrid artworks={artworks} variant="latest" />
    </DropsSection>
  );
};

export default LatestDrops;
