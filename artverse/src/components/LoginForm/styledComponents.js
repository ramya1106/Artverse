import styled, { keyframes, css } from 'styled-components';

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const blink = keyframes`
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
`;

// Two columns on desktop: sign-in form on the left, character on the right.
// On small screens they stack (character on top, shorter) so nothing is cropped.
export const LoginPage = styled.div`
  position: relative;
  z-index: 1;
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 2rem;
  max-width: 1200px;
  margin: 0 auto;
  padding: calc(${({ theme }) => theme.navHeight} + 1.5rem) 2rem 2rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    grid-template-columns: minmax(0, 1fr);
    align-content: center;
    gap: 1.25rem;
    padding: calc(${({ theme }) => theme.navHeight} + 1rem) 1.25rem 1.5rem;
  }
`;

export const LoginCard = styled.div`
  width: 100%;
  max-width: 400px;
  justify-self: center;
  animation: ${fadeUp} 0.6s ${({ theme }) => theme.transitions.smooth} both;
  transition: opacity 0.5s ease;
  opacity: ${({ $dimmed }) => ($dimmed ? 0.35 : 1)};
  pointer-events: ${({ $dimmed }) => ($dimmed ? 'none' : 'auto')};

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    order: 2;
  }
`;

// Right-hand side: glow + character + welcome caption
export const CharacterPanel = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  animation: ${fadeUp} 0.8s ${({ theme }) => theme.transitions.smooth} 0.1s both;

  &::before {
    content: '';
    position: absolute;
    inset: 4% 6%;
    background: radial-gradient(
      ellipse at 50% 55%,
      rgba(192, 57, 43, 0.32) 0%,
      rgba(122, 31, 22, 0.16) 40%,
      transparent 70%
    );
    filter: blur(18px);
    pointer-events: none;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    order: 1;
  }
`;

// The still image decides the size; the video sits exactly on top of it
export const CharacterFrame = styled.div`
  position: relative;
  display: flex;
  justify-content: center;
  max-width: 100%;
  min-height: 220px;
  background: #000; /* same black as the image and video, so there is no visible box */
  overflow: hidden;
  /* Soft edges: the picture fades into the page instead of ending in a hard rectangle */
  -webkit-mask-image:
    linear-gradient(to right, transparent, #000 12%, #000 88%, transparent),
    linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent);
  -webkit-mask-composite: source-in;
  mask-image:
    linear-gradient(to right, transparent, #000 12%, #000 88%, transparent),
    linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent);
  mask-composite: intersect;
`;

const mediaBase = css`
  display: block;
  max-width: 100%;
  max-height: min(72vh, 680px);
  width: auto;
  height: auto;
  object-fit: contain;
  transition: opacity 0.35s ease;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    max-height: 34vh;
  }
`;

export const CharacterStill = styled.img`
  ${mediaBase}
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
`;

export const CharacterVideo = styled.video`
  ${mediaBase}
  position: absolute;
  inset: 0;
  margin: auto;
  width: 100%;
  height: 100%;
  max-height: none;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  pointer-events: none;
`;

// Welcome message, typed in after a successful sign-in
export const WelcomeCaption = styled.p`
  position: relative;
  margin-top: 1rem;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: clamp(1.3rem, 3.2vw, 2rem);
  letter-spacing: 0.22em;
  color: ${({ theme }) => theme.colors.text};
  text-shadow: 0 0 18px rgba(192, 57, 43, 0.8);
  min-height: 1.3em; /* space is kept so nothing jumps when typing starts */
  pointer-events: none;

  &::after {
    content: '';
    display: ${({ $typing }) => ($typing ? 'inline-block' : 'none')};
    width: 2px;
    height: 0.9em;
    margin-left: 0.15em;
    vertical-align: -0.08em;
    background: ${({ theme }) => theme.colors.redBright};
    animation: ${blink} 0.9s steps(1) infinite;
  }
`;

export const LoginEyebrow = styled.span`
  display: block;
  font-size: 0.58rem;
  letter-spacing: 0.35em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.red};
  margin-bottom: 1rem;
  text-align: center;
`;

export const LoginTitle = styled.h1`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: 300;
  font-style: italic;
  color: ${({ theme }) => theme.colors.text};
  text-align: center;
  margin-bottom: 0.5rem;
`;

export const LoginSub = styled.p`
  font-size: 0.65rem;
  letter-spacing: 0.1em;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  margin-bottom: 2.5rem;
`;

export const Divider = styled.div`
  height: 1px;
  background: linear-gradient(
    to right,
    transparent,
    ${({ theme }) => theme.colors.border},
    transparent
  );
  margin-bottom: 2.5rem;
`;

export const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
`;

export const Input = styled.input`
  background: ${({ theme }) => theme.colors.surface2};
  border: 1px solid ${({ $error, theme }) =>
    $error ? theme.colors.red : theme.colors.border};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.78rem;
  padding: 0.9rem 1rem;
  border-radius: 1px;
  outline: none;
  transition: border-color ${({ theme }) => theme.transitions.fast};
  width: 100%;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textDim};
  }

  &:focus {
    border-color: ${({ $error, theme }) =>
      $error ? theme.colors.red : theme.colors.textMuted};
  }
`;

// The password field with the eye button inside it, on the right
export const PasswordWrapper = styled.div`
  position: relative;
  width: 100%;
`;

export const EyeButton = styled.button`
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  width: 2.7rem;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colors.textMuted};
  transition: color ${({ theme }) => theme.transitions.fast};

  svg { width: 18px; height: 18px; }

  &:hover,
  &:focus-visible { color: ${({ theme }) => theme.colors.text}; }
`;

export const ErrorMessage = styled.p`
  font-size: 0.62rem;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.red};
  padding: 0.75rem 1rem;
  background: rgba(192, 57, 43, 0.08);
  border: 1px solid rgba(192, 57, 43, 0.25);
  border-radius: 1px;
  margin-bottom: 1.25rem;
`;

export const LoginButton = styled.button`
  width: 100%;
  background: ${({ theme }) => theme.colors.red};
  color: #fff;
  padding: 0.95rem;
  font-size: 0.62rem;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  font-family: ${({ theme }) => theme.fonts.mono};
  border-radius: 1px;
  margin-top: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  transition: background ${({ theme }) => theme.transitions.fast};

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.redBright};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;
