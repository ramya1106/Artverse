// One artwork on its own address: /artwork/<title-words>-<id>. Open without login, on a phone or a computer.
// It shows the picture, title, details, free or Premium and THIS visitor's price. "Preview & Download" opens the same
// preview window the gallery uses, so purchase and download work exactly as before.
// (The link's preview for WhatsApp, LinkedIn and others comes from the server, see backend/share.js, because those
// sites do not run this code.)
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SiteNavbar from '../../components/SiteChrome/SiteNavbar';
import SiteFooter from '../../components/SiteChrome/SiteFooter';
import PreviewModal from '../../components/PreviewModal';
import usePageMeta from '../../hooks/usePageMeta';
import { usePricing } from '../../context/PricingContext';
import { fetchArtworkByRef } from '../../api';
import { copyText, shareLink, artworkUrl, artworkPath } from '../../utils/shareLink';
import { artworkAlt } from '../../utils/seo';
import { Spinner } from '../../styles/shared';
import { Main, Back, MediaBox, Side, Eyebrow, Title, Facts, Chips, KChip, Price, Actions, Primary, Ghost, Notice, Center } from './styledComponents';

const ArtworkPage = () => {
  const { ref } = useParams();
  const { priceOf } = usePricing();
  const [state, setState] = useState({ status: 'loading', artwork: null });
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading', artwork: null });
    fetchArtworkByRef(ref, { signal: controller.signal })
      .then((artwork) => setState({ status: 'ready', artwork }))
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setState({ status: err.status === 404 ? 'missing' : 'error', artwork: null });
      });
    return () => controller.abort();
  }, [ref, attempt]);

  const artwork = state.artwork;
  const name = artwork ? (artwork.title || (artwork.mediaType === 'video' ? 'Live wallpaper' : 'Digital artwork')) : 'Artwork';
  // The server writes its own tags into the page's HTML (backend/share.js); this keeps the tab and the tags right while the visitor browses.
  // The canonical address is the artwork's permanent link.
  usePageMeta(
    artwork ? `${name} | Artverse` : 'Artwork | Artverse',
    artwork ? `${artwork.category === 'Premium' ? 'Premium' : 'Free'} ${artwork.mediaType === 'video' ? 'live' : (artwork.device || '').toLowerCase()} wallpaper on Artverse, a digital art and wallpaper platform. Preview and download it.` : 'Artwork on Artverse.',
    artwork ? artworkPath(artwork) : undefined,
  );

  const price = artwork ? priceOf(artwork) : null;
  const isVideo = artwork?.mediaType === 'video';

  const handleShare = async () => {
    const url = artworkUrl(artwork);
    const result = await shareLink({ title: name, url });
    if (result === 'unsupported') {
      setCopied((await copyText(url)) ? 'Link copied' : url);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  return (
    <>
      <SiteNavbar />
      <Main>
        <Back as={Link} to="/#gallery-section">← Back to the gallery</Back>

        {state.status === 'loading' && <Center role="status"><Spinner /><Notice>Loading artwork…</Notice></Center>}

        {state.status === 'missing' && (
          <Center>
            <Eyebrow>Not available</Eyebrow>
            <Title>This artwork is no longer available</Title>
            <Notice>The link may be wrong, or the artwork was removed.</Notice>
            <Actions><Primary as={Link} to="/#gallery-section">Browse the gallery</Primary></Actions>
          </Center>
        )}

        {state.status === 'error' && (
          <Center role="alert">
            <Title>We could not load this artwork</Title>
            <Notice>Check your connection and try again.</Notice>
            <Actions><Primary onClick={() => setAttempt((n) => n + 1)}>Try again</Primary></Actions>
          </Center>
        )}

        {state.status === 'ready' && artwork && (
          <>
            <MediaBox $tall={artwork.height > artwork.width} onContextMenu={(e) => e.preventDefault()}>
              {isVideo
                ? <video src={artwork.imageURL} autoPlay muted loop playsInline aria-label={artworkAlt(artwork)} />
                : <img src={artwork.imageURL} alt={artworkAlt(artwork)} draggable={false} />}
            </MediaBox>
            <Side>
              <Eyebrow>{artwork.category === 'Premium' ? 'Premium' : 'Free'} · {artwork.device}</Eyebrow>
              <Title>{name}</Title>
              {price ? <Price aria-label="Price">{price.formatted}</Price> : <Notice>Free to download</Notice>}
              <Facts>
                <dt>Type</dt><dd>{isVideo ? 'Live wallpaper (video)' : 'Image'}</dd>
                <dt>Device</dt><dd>{artwork.device}</dd>
                <dt>Category</dt><dd>{artwork.category}</dd>
                {artwork.width && artwork.height && (<><dt>Size</dt><dd>{artwork.width} × {artwork.height}</dd></>)}
              </Facts>
              {artwork.keywords?.length > 0 && <Chips aria-label="Keywords">{artwork.keywords.map((k) => <KChip key={k}>{k}</KChip>)}</Chips>}
              <Actions>
                <Primary onClick={() => setOpen(true)}>{price ? 'Preview & Buy' : 'Preview & Download'}</Primary>
                <Ghost onClick={handleShare}>Share</Ghost>
              </Actions>
              {copied && <Notice role="status">{copied === 'Link copied' ? 'Link copied to the clipboard.' : `Copy this link: ${copied}`}</Notice>}
            </Side>
            {open && <PreviewModal artwork={artwork} onClose={() => setOpen(false)} />}
          </>
        )}
      </Main>
      <SiteFooter />
    </>
  );
};

export default ArtworkPage;
