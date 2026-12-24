import styled from 'styled-components';

export const GalleryWrapper = styled.div`
  padding: 1.5rem;
  background: ${({ theme }) => theme.colors.black};
  position: relative;
  z-index: 1;
  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    padding: 1rem 0.75rem 3rem;
  }
`;

export const GalleryMasonry = styled.div`
  columns: ${({ $cols }) => $cols || 4};
  column-gap: 16px;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    columns: 2; /* the loading placeholders follow the same limits as the gallery: 4 across, 2 on phones */
  }
  /* No max-width here, ArtworkCard limits its own width */
`;

export const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 5rem 2rem;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 0.7rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  gap: 1rem;

  svg {
    width: 40px;
    height: 40px;
    stroke: ${({ theme }) => theme.colors.textDim};
    fill: none;
    stroke-width: 1;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
`;

// The text under "No artworks match ..."
export const EmptyHint = styled.p`
  max-width: 360px;
  text-align: center;
  text-transform: none;
  letter-spacing: 0.04em;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.textDim};
`;

export const EmptyAction = styled.button`
  padding: 0.7rem 1.4rem;
  border: 1px solid ${({ theme }) => theme.colors.borderHover};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.6rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  transition: border-color ${({ theme }) => theme.transitions.fast};

  &:hover { border-color: ${({ theme }) => theme.colors.red}; }
`;

// While a new page is loading the old one stays on screen, a little dimmed, so the page does not jump
export const Busy = styled.div`
  opacity: ${({ $busy }) => ($busy ? 0.45 : 1)};
  pointer-events: ${({ $busy }) => ($busy ? 'none' : 'auto')};
  transition: opacity 0.2s ease;
`;
