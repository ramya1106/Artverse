// Share one artwork. Used on the public gallery cards and in the preview window. It uses the artwork's permanent link
// (utils/shareLink.js): the phone's own share sheet where there is one, otherwise the link is copied. It only ever
// handles what the server already sends to every visitor, so there is nothing admin-only in here.
import { useEffect, useRef, useState } from 'react';
import { shareArtwork } from '../../utils/shareLink';
import { CardShare, TextShare, Note } from './styledComponents';

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
  </svg>
);

const ShareButton = ({ artwork, variant = 'text' }) => {
  const [note, setNote] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = (text) => { setNote(text); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(null), 3500); };

  const onClick = async (event) => {
    event.stopPropagation(); // on a card, sharing must not also open the preview
    const result = await shareArtwork(artwork);
    if (result.status === 'copied') flash('Link copied');
    else if (result.status === 'manual') flash(`Copy this link: ${result.url}`);
  };

  if (variant === 'card') {
    return (
      <>
        <CardShare type="button" onClick={onClick} aria-label="Share this artwork" title="Share"><ShareIcon /></CardShare>
        {note && <Note $floating role="status">{note}</Note>}
      </>
    );
  }
  return (
    <>
      <TextShare type="button" onClick={onClick}><ShareIcon />Share Artwork</TextShare>
      {note && <Note role="status">{note}</Note>}
    </>
  );
};

export default ShareButton;
