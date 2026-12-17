import styled, { keyframes } from 'styled-components';

const rise = keyframes`from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; }`;
const spin = keyframes`to { transform: rotate(360deg); }`;

export const Screen = styled.main`
  position: relative;
  z-index: 1;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem 1rem;
`;

export const Card = styled.section`
  width: 100%;
  max-width: 440px;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  padding: 2.2rem 1.6rem 1.8rem;
  animation: ${rise} 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
  @media (min-width: ${({ theme }) => theme.breakpoints.md}) { padding: 2.6rem 2.4rem 2.2rem; }
`;

export const Brand = styled.p`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 1.5rem;
  letter-spacing: 0.25em;
  color: ${({ theme }) => theme.colors.text};
  margin-bottom: 1.4rem;
  span { color: ${({ theme }) => theme.colors.red}; }
`;

export const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.serif};
  font-weight: 300;
  font-size: 1.7rem;
  line-height: 1.2;
  color: ${({ theme }) => theme.colors.text};
  margin-bottom: 0.7rem;
`;

export const Sub = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.64rem;
  line-height: 1.8;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 1.4rem;
`;

export const Options = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

export const Option = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
  padding: 0.95rem 1rem;
  background: ${({ theme }) => theme.colors.surface2};
  border: 1px solid ${({ theme, $selected }) => ($selected ? theme.colors.red : theme.colors.border)};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  text-align: left;
  cursor: pointer;
  border-radius: 1px;
  transition: border-color 0.2s ease, background 0.2s ease;
  &:hover:not(:disabled) { border-color: ${({ theme }) => theme.colors.borderHover}; background: ${({ theme }) => theme.colors.surface3}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.red}; outline-offset: 2px; }
  &:disabled { opacity: 0.55; cursor: default; }
  small { color: ${({ theme }) => theme.colors.textMuted}; font-size: 0.58rem; letter-spacing: 0.15em; }
`;

export const Note = styled.p`
  margin-top: 1.1rem;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.56rem;
  line-height: 1.7;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textDim};
`;

export const Spin = styled.span`
  width: 14px; height: 14px; flex: none;
  border: 2px solid rgba(255, 255, 255, 0.25);
  border-top-color: ${({ theme }) => theme.colors.text};
  border-radius: 50%;
  animation: ${spin} 0.7s linear infinite;
`;

export const LoadingScreen = styled(Screen)`flex-direction: column; gap: 1rem;`;
