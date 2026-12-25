// Shown under every wall poster enquiry button. A mail link only works when the computer has a mail app set up for it,
// so the address is always written out, with a Copy button and a Gmail link as a way round.
import { useState } from 'react';
import styled from 'styled-components';
import { CONTACT_EMAIL } from '../../data/site';
import { copyText } from '../../utils/shareLink';
import { trackEvent } from '../../utils/analytics';

const Line = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: ${({ $end }) => ($end ? 'flex-end' : 'flex-start')};
  gap: 4px 10px;
  margin: 0;
  font-size: 0.66rem;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.textMuted};

  strong { font-weight: 600; color: ${({ theme }) => theme.colors.text}; user-select: all; word-break: break-all; }
  a, button {
    font: inherit;
    color: ${({ theme }) => theme.colors.text};
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
    padding: 0;
    background: none;
    border: none;
  }
  a:hover, button:hover { color: ${({ theme }) => theme.colors.red}; }
  @media (max-width: 480px) { justify-content: flex-start; }
`;

const PosterEmailHint = ({ gmailHref, end, track }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    trackEvent('wall_poster_enquiry', { ...track, method: 'copy_address' });
    const ok = await copyText(CONTACT_EMAIL);
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2000); }
  };
  return (
    <Line $end={end}>
      <span>Email us at <strong>{CONTACT_EMAIL}</strong></span>
      <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      <a href={gmailHref} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('wall_poster_enquiry', { ...track, method: 'gmail' })}>Open in Gmail</a>
    </Line>
  );
};

export default PosterEmailHint;
