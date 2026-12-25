import styled from 'styled-components';

export const PromoSection = styled.section`
  padding: 3rem 1.5rem 4rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    padding: 2.5rem 1rem 3rem;
  }
`;

export const PromoCard = styled.div`
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  align-items: center;
  gap: 2.5rem;
  padding: 2.5rem 3rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 14px;
  background: ${({ theme }) => theme.colors.surface2 || theme.colors.surface};

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    grid-template-columns: 1fr;
    gap: 1.8rem;
    padding: 1.8rem 1.2rem;
  }
`;

export const PromoText = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
`;

export const PromoEyebrow = styled.span`
  font-size: 0.58rem;
  letter-spacing: 0.35em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.red};
`;

export const PromoTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-size: clamp(1.8rem, 3.4vw, 2.8rem);
  font-weight: 300;
  font-style: italic;
  color: ${({ theme }) => theme.colors.text};
`;

export const PromoDesc = styled.p`
  max-width: 34rem;
  font-size: 0.9rem;
  line-height: 1.7;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const PromoLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-radius: 8px;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #fff;
  background: ${({ theme }) => theme.colors.red};
  transition: background 0.18s, transform 0.15s;

  &:hover { background: ${({ theme }) => theme.colors.redBright}; transform: translateY(-1px); }
`;

// An illustrative room: a dark wall with the artworks hung in thin black frames, a warm lamp glow, a wooden sideboard.
// It is a picture of the idea, not a product. Every artwork is shown whole, in its own shape.
export const Wall = styled.div`
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 11;
  border-radius: 10px;
  overflow: hidden;
  background: #1a1a1c;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    aspect-ratio: 4 / 3;
  }
`;

export const Frames = styled.div`
  position: absolute;
  z-index: 1;
  top: 8%;
  left: 5%;
  right: 5%;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: 4%;
`;

export const Frame = styled.div`
  position: relative;
  box-sizing: border-box;
  flex: none;
  width: ${({ $width }) => $width};
  aspect-ratio: ${({ $ratio }) => $ratio};
  border: 5px solid #0a0a0a;
  background: #000;
  box-shadow: 0 14px 28px rgba(0, 0, 0, 0.6), 0 2px 5px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.06);

  img { display: block; width: 100%; height: 100%; object-fit: cover; }

  @media (max-width: 480px) { border-width: 3px; }
`;

export const WallNote = styled.span`
  position: absolute;
  z-index: 1;
  right: 12px;
  bottom: 8px;
  font-size: 0.5rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.7;
`;
