import styled from 'styled-components';

export const PageWrapper = styled.div`
  position: relative;
  z-index: 1;
  min-height: 100vh;
  background: transparent;   /* Hero shows canvas; sections below have their own bg */
`;

export const StatsDivider = styled.div`
  height: 5rem;
  background: linear-gradient(
    to bottom,
    ${({ theme }) => theme.colors.black},
    ${({ theme }) => theme.colors.surface}
  );
  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    height: 3rem;
  }
`;

export const GalleryAnchor = styled.div`
  scroll-margin-top: calc(
    ${({ theme }) => theme.navHeight} + ${({ theme }) => theme.filterBarHeight}
  );
`;

// The navbar and footer live in components/SiteChrome so every page can use them. They are re-exported here
// so the home page imports stay as they were.
export * from '../../components/SiteChrome/styledComponents';
