import styled, { keyframes } from 'styled-components';

const shimmer = keyframes`
  0%   { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
`;

export const CardWrapper = styled.div`
  break-inside: avoid;
  margin-bottom: 16px;
  width: 100%;
  max-width: 220px;
  margin-left: auto;
  margin-right: auto;

  /* Inside the balanced grid the tile sets the size and the position */
  ${({ $fill }) => $fill && `
    max-width: none;
    height: 100%;
    margin: 0;
  `}

  &:hover img { transform: scale(1.03); }
  &:hover video { transform: scale(1.03); }
  &:hover [data-overlay] { opacity: 1; }
`;

export const CardImage = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: ${({ $cover }) => ($cover ? 'cover' : 'fill')};
  display: block;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.surface2};
  opacity: 0;
  transition: opacity 0.5s ease, transform ${({ theme }) => theme.transitions.slow};

  &.loaded { opacity: 1; }
`;

// Same as CardImage but for video
export const CardVideo = styled.video`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover; /* videos look better with cover than fill */
  display: block;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.surface2};
  opacity: ${({ $loaded }) => $loaded ? 1 : 0};
  transition: opacity 0.5s ease, transform ${({ theme }) => theme.transitions.slow};
`;

export const CardImagePlaceholder = styled.div`
  position: absolute;
  inset: 0;
  background: ${({ theme }) => theme.colors.surface2};
  border-radius: 12px;
  overflow: hidden;
  transition: opacity 0.3s ease;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      135deg,
      transparent 40%,
      rgba(255, 255, 255, 0.025) 50%,
      transparent 60%
    );
    animation: ${shimmer} 2.5s ease-in-out infinite;
  }
`;

export const CardOverlay = styled.div.attrs({ 'data-overlay': true })`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  opacity: 0;
  transition: opacity ${({ theme }) => theme.transitions.smooth};
`;

// Views and downloads, side by side in the top right corner of the picture. It sits on the picture itself
// (not under it), so the card keeps the artwork's own shape. It never takes a click: the click goes through
// to the card and opens the preview.
export const StatsOverlay = styled.div`
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: rgba(255, 255, 255, 0.92);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.62rem;
  line-height: 1;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
  user-select: none;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);

  @media (max-width: ${({ theme }) => theme.breakpoints.sm}) {
    top: 6px;
    right: 6px;
    gap: 6px;
    padding: 3px 6px;
    font-size: 0.56rem;
  }
`;

export const StatItem = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;

  svg {
    width: 11px;
    height: 11px;
    flex: none;
    @media (max-width: ${({ theme }) => theme.breakpoints.sm}) {
      width: 10px;
      height: 10px;
    }
  }
`;

// Small badge that tells the user it is a video
export const VideoPlayIndicator = styled.div`
  position: absolute;
  top: 8px;
  left: 8px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: 0.5rem;
  padding: 3px 6px;
  border-radius: 4px;
  letter-spacing: 0.05em;
  pointer-events: none;
  z-index: 1;
  backdrop-filter: blur(4px);
`;

// The price of a Premium artwork in the visitor's own currency, bottom left on the picture. It never takes a click.
export const PriceTag = styled.div`
  position: absolute;
  bottom: 8px;
  left: 8px;
  z-index: 2;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(192, 57, 43, 0.85);
  color: #fff;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.58rem;
  line-height: 1;
  letter-spacing: 0.04em;
  white-space: nowrap;
  pointer-events: none;
  user-select: none;

  @media (max-width: ${({ theme }) => theme.breakpoints.sm}) {
    bottom: 6px;
    left: 6px;
    padding: 3px 6px;
    font-size: 0.52rem;
  }
`;
