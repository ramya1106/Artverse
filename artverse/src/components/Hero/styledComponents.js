import styled, { keyframes } from 'styled-components';

// A slow, low contrast red glow behind the copy
const emberBloom = keyframes`
  0%   { opacity: 0.12; transform: translate3d(-1.5%, 1%, 0) scale(0.94); }
  50%  { opacity: 0.28; transform: translate3d(1.5%, -1%, 0) scale(1.04); }
  100% { opacity: 0.18; transform: translate3d(0, 1.5%, 0) scale(0.98); }
`;

export const HeroSection = styled.section`
  /* vh first as a fallback, svh where supported (stable on phones with moving address bars) */
  min-height: max(560px, calc(100vh - ${({ theme }) => theme.navHeight}));
  min-height: max(560px, calc(100svh - ${({ theme }) => theme.navHeight}));
  margin-top: ${({ theme }) => theme.navHeight};
  display: grid;
  grid-template-columns: 1fr 1fr;
  overflow: hidden;
  position: relative;
  isolation: isolate;

  /* On mobile the hero shows the same background picture as on desktop (see HeroBackground), without the cursor picture */
  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    grid-template-columns: 1fr;
    min-height: calc(60vh - ${({ theme }) => theme.navHeight});
    min-height: calc(60svh - ${({ theme }) => theme.navHeight});
  }
`;

// The hero background. Phones get the upper picture and the glow and embers; laptops and desktops also get the cursor picture.
export const BackgroundLayer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.black};

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    background:
      linear-gradient(to bottom, ${({ theme }) => theme.colors.black}, transparent 90px),
      linear-gradient(to top, ${({ theme }) => theme.colors.black}, transparent 90px),
      linear-gradient(90deg, rgba(8,8,8,0.48) 0%, rgba(8,8,8,0.40) 25%, rgba(8,8,8,0.28) 45%, rgba(8,8,8,0.15) 70%, rgba(8,8,8,0.08) 100%);
  }

  &::after {
    content: '';
    position: absolute;
    z-index: 1;
    left: -12%;
    top: 8%;
    width: 68%;
    height: 88%;
    opacity: 0.25;
    filter: blur(34px);
    background:
      radial-gradient(ellipse at 24% 48%, rgba(192, 57, 43, 0.26), transparent 38%),
      radial-gradient(ellipse at 58% 70%, rgba(231, 76, 60, 0.16), transparent 34%),
      radial-gradient(ellipse at 38% 18%, rgba(122, 31, 22, 0.34), transparent 42%);
    animation: ${emberBloom} 8s ease-in-out infinite alternate;
  }

  @media (prefers-reduced-motion: reduce) {
    &::after { animation: none; }
  }
`;

export const BackgroundCanvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
`;

export const HeroLeft = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 4rem 3rem 4rem 4rem;
  position: relative;
  z-index: 2;

  @media (max-width: ${({ theme }) => theme.breakpoints.lg}) { padding: 3rem 2rem; }

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    padding: 3rem 1rem 2.5rem;
  }
`;

export const HeroEyebrow = styled.span`
  display: block;
  font-size: clamp(0.62rem, 0.55rem + 0.2vw, 0.72rem);
  letter-spacing: 0.35em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.red};
  margin-bottom: 1.5rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    letter-spacing: 0.25em;
    margin-bottom: 1rem;
  }
`;

export const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-size: clamp(2.8rem, 5.5vw, 5.5rem);
  font-weight: 300;
  font-style: italic;
  line-height: 1.05;
  margin-bottom: 1.5rem;
  color: ${({ theme }) => theme.colors.text};
  overflow-wrap: break-word;

  strong {
    font-style: normal;
    font-weight: 600;
    display: block;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    font-size: clamp(2rem, 10vw, 3.4rem);
    margin-bottom: 1.1rem;
  }
`;

export const HeroBody = styled.p`
  font-size: clamp(0.72rem, 0.6rem + 0.3vw, 0.85rem);
  line-height: 1.85;
  color: ${({ theme }) => theme.colors.textMuted};
  max-width: 340px;
  margin-bottom: 2.5rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    font-size: 0.85rem;
    max-width: 420px;
    margin-bottom: 1.75rem;
  }
`;

export const HeroActions = styled.div`
  display: flex;
  gap: 1rem;
  align-items: center;
  flex-wrap: wrap;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    gap: 0.75rem;
    & > button { flex: 1 1 140px; }
  }
`;

export const PrimaryButton = styled.button`
  background: ${({ theme }) => theme.colors.red};
  color: #fff;
  padding: 0.85rem 2.2rem;
  font-size: 0.62rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  font-family: ${({ theme }) => theme.fonts.mono};
  border-radius: 1px;
  transition: all ${({ theme }) => theme.transitions.fast};

  &:hover { background: ${({ theme }) => theme.colors.redBright}; transform: translateY(-2px); }
  &:active { transform: translateY(0); }

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    min-height: 44px;
    padding: 0.85rem 1.25rem;
    font-size: 0.66rem;
    letter-spacing: 0.2em;
  }
`;

export const GhostButton = styled.button`
  background: transparent;
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 0.85rem 2.2rem;
  font-size: 0.62rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  font-family: ${({ theme }) => theme.fonts.mono};
  border: 1px solid ${({ theme }) => theme.colors.borderHover};
  border-radius: 1px;
  transition: all ${({ theme }) => theme.transitions.fast};

  &:hover { color: ${({ theme }) => theme.colors.text}; border-color: ${({ theme }) => theme.colors.textMuted}; }

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    min-height: 44px;
    padding: 0.85rem 1.25rem;
    font-size: 0.66rem;
    letter-spacing: 0.2em;
  }
`;

// The right half is left open so the background shows through. It is only a grid cell.
export const HeroRight = styled.div`
  height: 100%;
  position: relative;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    display: none;
  }
`;