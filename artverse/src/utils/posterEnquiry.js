// The "Request Wall Poster" email. It only opens the visitor's own email app, nothing is sent or stored by the site.
// The artwork link is the same public link the Share button uses (artworkUrl).
import { CONTACT_EMAIL } from '../data/site.js';
import { artworkUrl } from './shareLink.js';

const mailto = (subject, body) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// The same email as a Gmail compose page, for visitors whose computer has no mail app (or opens the wrong one)
const gmail = (subject, body) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONTACT_EMAIL)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

const artworkTexts = (artwork, origin) => {
  const title = (artwork?.title || '').trim() || 'Untitled artwork';
  return [
    `Wall Poster Enquiry \u2013 ${title}`,
    `Hello Artverse Team,\n\nI'm interested in getting this artwork as a high-quality physical wall poster.\n\nArtwork: ${title}\nArtwork link: ${artworkUrl(artwork, origin)}\n\nPlease share further details.\n\nThank you!`,
  ];
};
const generalTexts = () => [
  'Wall Poster Enquiry',
  `Hello Artverse Team,\n\nI'm interested in getting Artverse designs as high-quality physical wall posters.\n\nPlease share further details.\n\nThank you!`,
];

export const posterGmailLink = (artwork, origin) => gmail(...artworkTexts(artwork, origin));
export const generalPosterGmailLink = () => gmail(...generalTexts());

export const posterEnquiryLink = (artwork, origin) => {
  const title = (artwork?.title || '').trim() || 'Untitled artwork';
  return mailto(
    `Wall Poster Enquiry \u2013 ${title}`,
    `Hello Artverse Team,\n\nI'm interested in getting this artwork as a high-quality physical wall poster.\n\nArtwork: ${title}\nArtwork link: ${artworkUrl(artwork, origin)}\n\nPlease share further details.\n\nThank you!`,
  );
};

// The general enquiry from the homepage section (no particular artwork)
export const generalPosterEnquiryLink = () => mailto(
  'Wall Poster Enquiry',
  `Hello Artverse Team,\n\nI'm interested in getting Artverse designs as high-quality physical wall posters.\n\nPlease share further details.\n\nThank you!`,
);
