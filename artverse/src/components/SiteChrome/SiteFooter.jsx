// The footer, the same on every page. On the home page the Explore links scroll to a section (pass onScrollTo).
// On the other pages they go back to the home page at that section.
import { Link } from 'react-router-dom';
import {
  PageFooter,
  FooterTop, FooterBrand, FooterLogo, FooterTagline,
  SocialRow, SocialLink,
  FooterCol, FooterColTitle, FooterLinks, FooterLinkItem,
  FooterBottom, FooterCopy, FooterLegal,
} from './styledComponents';
import { InstagramIcon, XIcon, YoutubeIcon, KofiIcon } from './SocialIcons';
import { INSTAGRAM_URL, TWITTER_URL, YOUTUBE_URL, KOFI_URL } from '../../data/site';

const SiteFooter = ({ onScrollTo }) => {
  // One Explore link: a scroll on the home page, a link to the home page section elsewhere
  const exploreLink = (id, label) => (
    <FooterLinkItem>
      {onScrollTo
        ? <a href={`/#${id}`} onClick={(e) => { e.preventDefault(); onScrollTo(id); }}>{label}</a>
        : <Link to={`/#${id}`}>{label}</Link>}
    </FooterLinkItem>
  );

  return (
    <PageFooter id="site-footer">
      <FooterTop>

        {/* Brand column */}
        <FooterBrand>
          <FooterLogo>ART<span>V</span>ERSE</FooterLogo>
          <FooterTagline>
            Premium digital art for those who demand excellence.
            A creator-owned art platform.
          </FooterTagline>
          <SocialRow>
            <SocialLink href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" title="Instagram" aria-label="Instagram">
              <InstagramIcon />
            </SocialLink>
            <SocialLink href={TWITTER_URL} target="_blank" rel="noopener noreferrer" title="X / Twitter" aria-label="X / Twitter">
              <XIcon />
            </SocialLink>
            <SocialLink href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer" title="YouTube" aria-label="YouTube">
              <YoutubeIcon />
            </SocialLink>
            <SocialLink href={KOFI_URL} target="_blank" rel="noopener noreferrer" title="Support on Ko-fi" aria-label="Support on Ko-fi">
              <KofiIcon />
            </SocialLink>
          </SocialRow>
        </FooterBrand>

        {/* Explore column */}
        <FooterCol>
          <FooterColTitle>Explore</FooterColTitle>
          <FooterLinks>
            {exploreLink('gallery-section', 'Gallery')}
            {exploreLink('latest-drops', 'Latest Drops')}
            {exploreLink('gallery-section', 'Top')}
            {exploreLink('gallery-section', 'Premium')}
            <FooterLinkItem><Link to="/wallpapers/mobile">Mobile Wallpapers</Link></FooterLinkItem>
            <FooterLinkItem><Link to="/wallpapers/desktop">Desktop Wallpapers</Link></FooterLinkItem>
          </FooterLinks>
        </FooterCol>

        {/* Connect column */}
        <FooterCol>
          <FooterColTitle>Connect</FooterColTitle>
          <FooterLinks>
            <FooterLinkItem>
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a>
            </FooterLinkItem>
            <FooterLinkItem>
              <a href={TWITTER_URL} target="_blank" rel="noopener noreferrer">X / Twitter</a>
            </FooterLinkItem>
            <FooterLinkItem>
              <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer">YouTube</a>
            </FooterLinkItem>
            <FooterLinkItem>
              <a href={KOFI_URL} target="_blank" rel="noopener noreferrer">Support on Ko-fi ☕</a>
            </FooterLinkItem>
          </FooterLinks>
        </FooterCol>

        {/* Company and legal column */}
        <FooterCol>
          <FooterColTitle>Company</FooterColTitle>
          <FooterLinks>
            <FooterLinkItem><Link to="/about">About Us</Link></FooterLinkItem>
            <FooterLinkItem><Link to="/contact">Contact Us</Link></FooterLinkItem>
            <FooterLinkItem><Link to="/privacy-policy">Privacy Policy</Link></FooterLinkItem>
            <FooterLinkItem><Link to="/terms">Terms &amp; Conditions</Link></FooterLinkItem>
          </FooterLinks>
        </FooterCol>

      </FooterTop>

      <FooterBottom>
        <FooterCopy>© 2026 Artverse. All rights reserved.</FooterCopy>
        <FooterLegal>Artwork may not be copied or redistributed without permission.</FooterLegal>
      </FooterBottom>
    </PageFooter>
  );
};

export default SiteFooter;
