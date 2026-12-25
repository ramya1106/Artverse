// A small enquiry section near the bottom of the home page. It shows one of the site's own artworks in a poster frame
// (illustration only, the artwork itself is shown whole and unchanged) and a link that opens an email. No prices,
// no ordering: everything is arranged by email.
import { useState, useEffect } from 'react';
import { fetchLatest } from '../../api';
import { generalPosterEnquiryLink, generalPosterGmailLink } from '../../utils/posterEnquiry';
import Room from './Room';
import { trackEvent } from '../../utils/analytics';
import PosterEmailHint from '../PosterEmailHint';
import {
  PromoSection, PromoCard, PromoText, PromoEyebrow, PromoTitle, PromoDesc, PromoLink, Wall, Frames, Frame, WallNote,
} from './styledComponents';

const WallPosterPromo = () => {
  const [arts, setArts] = useState([]);

  useEffect(() => {
    let live = true;
    fetchLatest()
      .then((list) => { if (live) setArts((list || []).filter((a) => a && a.imageURL && a.mediaType !== 'video').slice(0, 3)); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const numRatio = (a) => (Number(a.width) > 0 && Number(a.height) > 0 ? a.width / a.height : 3 / 4);
  // All frames hang at the same height, as tall as fits (never taller than 30% of the wall's width). Widths follow each artwork's own shape.
  const sum = arts.reduce((t, a) => t + numRatio(a), 0);
  const frameH = sum ? Math.min(0.27, (0.9 - 0.04 * (arts.length - 1)) / sum) : 0;

  return (
    <PromoSection id="wall-posters">
      <PromoCard>
        <PromoText>
          <PromoEyebrow>Wall Posters</PromoEyebrow>
          <PromoTitle>Artverse, Beyond the Screen.</PromoTitle>
          <PromoDesc>
            Want your favourite art on your walls? Explore the possibility of getting your favourite Artverse designs as high-quality wall posters.
          </PromoDesc>
          <PromoLink href={generalPosterEnquiryLink()} onClick={() => trackEvent('wall_poster_enquiry', { location: 'homepage', method: 'email' })}>Enquire by email</PromoLink>
          <PosterEmailHint gmailHref={generalPosterGmailLink()} track={{ location: 'homepage' }} />
        </PromoText>
        {arts.length > 0 && (
          <Wall aria-hidden="true">
            <Room />
            <Frames>
              {arts.map((a) => (
                <Frame key={a._id} $ratio={numRatio(a)} $width={`${((numRatio(a) * frameH) / 0.9) * 100}%`}>
                  <img src={a.imageURL} alt="" loading="lazy" draggable={false} onContextMenu={(e) => e.preventDefault()} />
                </Frame>
              ))}
            </Frames>
            <WallNote>Illustration</WallNote>
          </Wall>
        )}
      </PromoCard>
    </PromoSection>
  );
};

export default WallPosterPromo;
