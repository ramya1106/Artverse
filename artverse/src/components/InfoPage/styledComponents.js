import styled from 'styled-components';

// Reading pages (About, Contact, Privacy Policy, Terms). Same colours, fonts and spacing as the rest of the
// site. Plain and quiet on purpose: long text has to be easy to read.

export const InfoWrapper = styled.div`
  position: relative;
  z-index: 1;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: transparent;   /* the animated background (drawn once, in App) shows through */
  padding-top: ${({ theme }) => theme.navHeight};
`;

export const InfoMain = styled.main`
  flex: 1;
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  padding: 3.5rem 2rem 5rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    padding: 2.25rem 1rem 3.5rem;
  }
`;

export const BackLink = styled.a`
  display: inline-block;
  font-size: 0.62rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  transition: color ${({ theme }) => theme.transitions.fast};
  &:hover { color: ${({ theme }) => theme.colors.text}; }
`;

export const InfoHeader = styled.header`
  margin: 2rem 0 2.5rem;
  padding-bottom: 2rem;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

export const Eyebrow = styled.span`
  display: block;
  font-size: 0.58rem;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.red};
  margin-bottom: 0.75rem;
`;

export const InfoTitle = styled.h1`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-weight: 400;
  font-size: clamp(2rem, 5vw, 3rem);
  line-height: 1.15;
  color: ${({ theme }) => theme.colors.text};
`;

export const Lead = styled.p`
  margin-top: 1rem;
  font-family: ${({ theme }) => theme.fonts.serif};
  font-style: italic;
  font-size: 1.3rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Updated = styled.p`
  margin-top: 1rem;
  font-size: 0.6rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

export const Prose = styled.div`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-size: 1.12rem;
  line-height: 1.8;
  color: ${({ theme }) => theme.colors.text};
  overflow-wrap: anywhere;
  text-shadow: 0 0 12px rgba(8, 8, 8, 0.9);

  a {
    color: ${({ theme }) => theme.colors.redBright};
    text-decoration: underline;
    text-underline-offset: 3px;
    &:hover { color: ${({ theme }) => theme.colors.text}; }
  }
  strong { font-weight: 600; }
  p { margin-bottom: 1rem; }
  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 0.78em;
    padding: 0.1rem 0.4rem;
    background: ${({ theme }) => theme.colors.surface2};
    border: 1px solid ${({ theme }) => theme.colors.border};
  }
`;

export const Section = styled.section`
  margin-top: 2.75rem;
  scroll-margin-top: calc(${({ theme }) => theme.navHeight} + 1rem);
  &:first-child { margin-top: 0; }
`;

export const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-weight: 600;
  font-size: 1.6rem;
  line-height: 1.25;
  color: ${({ theme }) => theme.colors.text};
  margin-bottom: 1rem;
  padding-left: 0.85rem;
  border-left: 2px solid ${({ theme }) => theme.colors.red};
`;

export const SubTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-weight: 400;
  font-size: 0.68rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 1.5rem 0 0.6rem;
`;

export const List = styled.ul`
  margin: 0 0 1rem 1.25rem;
  li { margin-bottom: 0.45rem; padding-left: 0.25rem; }
  li::marker { color: ${({ theme }) => theme.colors.red}; }
`;

// A short box for something the reader should not miss
export const Callout = styled.div`
  margin: 1.25rem 0;
  padding: 1rem 1.25rem;
  background: rgba(15, 15, 15, 0.82);
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-left: 2px solid ${({ theme }) => theme.colors.red};
  p:last-child { margin-bottom: 0; }
`;

// "On this page" list at the top of the long policies
export const Toc = styled.nav`
  margin-bottom: 2.5rem;
  padding: 1.25rem 1.5rem;
  background: rgba(15, 15, 15, 0.82);
  border: 1px solid ${({ theme }) => theme.colors.border};

  ol { margin: 0.75rem 0 0 1.25rem; font-family: ${({ theme }) => theme.fonts.serif}; font-size: 1.05rem; line-height: 1.9; }
  li::marker { color: ${({ theme }) => theme.colors.textDim}; }
  a { color: ${({ theme }) => theme.colors.textMuted}; &:hover { color: ${({ theme }) => theme.colors.text}; } }
`;

export const TocTitle = styled.p`
  font-size: 0.58rem;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

// Contact page: one card per kind of enquiry
export const CardGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
  margin: 1.25rem 0 0.5rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    grid-template-columns: 1fr;
  }
`;

export const Card = styled.div`
  padding: 1.25rem 1.4rem;
  background: rgba(15, 15, 15, 0.82);
  border: 1px solid ${({ theme }) => theme.colors.border};

  h3 {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-weight: 400;
    font-size: 0.66rem;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.red};
    margin-bottom: 0.65rem;
  }
  p { font-size: 1.02rem; line-height: 1.65; margin-bottom: 0.6rem; }
  p:last-child { margin-bottom: 0; }
`;

export const SocialList = styled.ul`
  list-style: none;
  margin: 0.75rem 0 1rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;

  a {
    display: inline-block;
    padding: 0.55rem 1.1rem;
    border: 1px solid ${({ theme }) => theme.colors.border};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 0.64rem;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    text-decoration: none;
    color: ${({ theme }) => theme.colors.textMuted};
    transition: all ${({ theme }) => theme.transitions.fast};
    &:hover { border-color: ${({ theme }) => theme.colors.red}; color: ${({ theme }) => theme.colors.text}; }
  }
`;

// Marks text the owner must replace or confirm before publishing. Easy to find, impossible to miss.
export const Placeholder = styled.span`
  display: inline-block;
  padding: 0.05rem 0.5rem;
  background: rgba(231, 76, 60, 0.12);
  border: 1px dashed ${({ theme }) => theme.colors.redBright};
  color: ${({ theme }) => theme.colors.redBright};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.8rem;
  letter-spacing: 0.04em;
`;
