// The frame of every information page: navbar, a way back to the gallery, the title, the text, the footer.
import { Link, useLocation } from 'react-router-dom';
import SiteNavbar from '../SiteChrome/SiteNavbar';
import SiteFooter from '../SiteChrome/SiteFooter';
import usePageMeta from '../../hooks/usePageMeta';
import {
  InfoWrapper, InfoMain, BackLink, InfoHeader, Eyebrow, InfoTitle, Lead, Updated, Prose,
} from './styledComponents';

const InfoPage = ({ metaTitle, metaDescription, eyebrow, title, lead, updated, children }) => {
  const { pathname } = useLocation();
  usePageMeta(metaTitle, metaDescription, pathname);
  return (
    <InfoWrapper>
      <SiteNavbar />
      <InfoMain>
        <BackLink as={Link} to="/#gallery-section">← Back to the gallery</BackLink>
        <InfoHeader>
          <Eyebrow>{eyebrow}</Eyebrow>
          <InfoTitle>{title}</InfoTitle>
          {lead && <Lead>{lead}</Lead>}
          {updated && <Updated>Last updated: {updated}</Updated>}
        </InfoHeader>
        <Prose>{children}</Prose>
        <BackLink as={Link} to="/#gallery-section" style={{ marginTop: '3rem' }}>← Back to the gallery</BackLink>
      </InfoMain>
      <SiteFooter />
    </InfoWrapper>
  );
};

export default InfoPage;
