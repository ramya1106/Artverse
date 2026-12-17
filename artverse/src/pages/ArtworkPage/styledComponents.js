import styled from 'styled-components';

export const Main = styled.main`
  position: relative;
  z-index: 1;
  max-width: 1100px;
  margin: 0 auto;
  padding: calc(${({ theme }) => theme.navHeight} + 1.5rem) 1rem 3rem;
  display: grid;
  gap: 1.5rem;
  grid-template-columns: 1fr;
  @media (min-width: ${({ theme }) => theme.breakpoints.md}) { grid-template-columns: minmax(0, 1fr) 340px; gap: 2.5rem; padding-inline: 1.5rem; align-items: start; }
`;

export const Back = styled.a`
  grid-column: 1 / -1;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.6rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  &:hover { color: ${({ theme }) => theme.colors.text}; }
`;

export const MediaBox = styled.div`
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  justify-content: center;
  img, video { display: block; width: 100%; max-height: 78vh; object-fit: contain; }
  @media (min-width: ${({ theme }) => theme.breakpoints.md}) { img, video { max-width: ${({ $tall }) => ($tall ? '460px' : '100%')}; } }
`;

export const Side = styled.aside`display: flex; flex-direction: column; gap: 1rem;`;

export const Eyebrow = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.58rem;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.red};
`;

export const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-weight: 300;
  font-size: 2rem;
  line-height: 1.15;
  color: ${({ theme }) => theme.colors.text};
  overflow-wrap: anywhere;
`;

export const Facts = styled.dl`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.5rem 1.2rem;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.66rem;
  letter-spacing: 0.06em;
  dt { color: ${({ theme }) => theme.colors.textMuted}; text-transform: uppercase; letter-spacing: 0.18em; font-size: 0.56rem; align-self: center; }
  dd { color: ${({ theme }) => theme.colors.text}; margin: 0; }
`;

export const Chips = styled.div`display: flex; flex-wrap: wrap; gap: 0.4rem;`;
export const KChip = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.58rem;
  letter-spacing: 0.08em;
  padding: 0.3rem 0.6rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Price = styled.p`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 2rem;
  letter-spacing: 0.08em;
  color: ${({ theme }) => theme.colors.text};
`;

export const Actions = styled.div`display: flex; flex-wrap: wrap; gap: 0.6rem;`;
const btn = `
  font-family: 'DM Mono', monospace;
  font-size: 0.62rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  padding: 0.95rem 1.4rem;
  border-radius: 1px;
  cursor: pointer;
  flex: 1 1 auto;
  text-align: center;
`;
export const Primary = styled.button`
  ${btn}
  background: ${({ theme }) => theme.colors.red};
  border: 1px solid ${({ theme }) => theme.colors.red};
  color: #fff;
  &:hover { background: ${({ theme }) => theme.colors.redBright}; }
`;
export const Ghost = styled.button`
  ${btn}
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.text};
  &:hover { border-color: ${({ theme }) => theme.colors.borderHover}; }
`;

export const Notice = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.62rem;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Center = styled.div`
  grid-column: 1 / -1;
  text-align: center;
  padding: 4rem 1rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
`;
