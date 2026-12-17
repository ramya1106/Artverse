import styled from 'styled-components';

const mono = ({ theme }) => theme.fonts.mono;

// A round icon on the corner of a gallery card
export const CardShare = styled.button`
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 3;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: rgba(255, 255, 255, 0.92);
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
  svg { width: 14px; height: 14px; }
  &:hover { background: rgba(192, 57, 43, 0.9); }
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  @media (max-width: ${({ theme }) => theme.breakpoints.sm}) { right: 6px; bottom: 6px; width: 28px; height: 28px; }
`;

// A text button with an icon, for the preview window
export const TextShare = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1rem;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${mono};
  font-size: 0.6rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  border-radius: 1px;
  cursor: pointer;
  transition: border-color 0.2s ease;
  svg { width: 14px; height: 14px; }
  &:hover { border-color: ${({ theme }) => theme.colors.borderHover}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.red}; outline-offset: 2px; }
  @media (max-width: 480px) { justify-content: center; width: 100%; }
`;

// "Link copied" bubble. On a card it floats above the button, in the window it sits in the flow.
export const Note = styled.span`
  font-family: ${mono};
  font-size: 0.6rem;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.text};
  word-break: break-all;
  ${({ $floating }) => ($floating ? `
    position: absolute; right: 8px; bottom: 44px; z-index: 4; max-width: 85%;
    padding: 5px 9px; border-radius: 999px; background: rgba(0,0,0,0.8); white-space: nowrap; pointer-events: none;
  ` : '')}
`;
