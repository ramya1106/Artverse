import styled from 'styled-components';

export const Box = styled.fieldset`
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.surface2};
  padding: 1rem;
  margin: 0 0 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  min-width: 0;
  legend { font-family: ${({ theme }) => theme.fonts.mono}; font-size: 0.58rem; letter-spacing: 0.25em; text-transform: uppercase; color: ${({ theme }) => theme.colors.textMuted}; padding: 0 0.4rem; }
`;
export const Choice = styled.label`
  display: flex; align-items: center; gap: 0.6rem; cursor: pointer;
  font-family: ${({ theme }) => theme.fonts.mono}; font-size: 0.66rem; letter-spacing: 0.06em; color: ${({ theme }) => theme.colors.text};
  input { accent-color: ${({ theme }) => theme.colors.red}; }
`;
export const Field = styled.input`
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.75rem;
  padding: 0.6rem 0.7rem;
  border-radius: 1px;
  width: 100%;
  min-width: 0;
  outline: none;
  &:focus { border-color: ${({ theme }) => theme.colors.textMuted}; }
  &:disabled { opacity: 0.6; }
`;
export const Row = styled.div`
  display: grid;
  grid-template-columns: minmax(90px, 1fr) minmax(90px, 1.2fr) auto;
  align-items: center;
  gap: 0.6rem;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.64rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;
export const Prefix = styled.span`display: flex; align-items: center; gap: 0.4rem; color: ${({ theme }) => theme.colors.text}; input { flex: 1; }`;
export const Link = styled.button`
  background: none; border: 0; padding: 0; cursor: pointer;
  font-family: ${({ theme }) => theme.fonts.mono}; font-size: 0.56rem; letter-spacing: 0.1em; text-decoration: underline;
  color: ${({ theme }) => theme.colors.textMuted};
  &:hover { color: ${({ theme }) => theme.colors.text}; }
`;
export const Note = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono}; font-size: 0.58rem; line-height: 1.6; letter-spacing: 0.04em; color: ${({ theme }) => theme.colors.textMuted};
`;
export const ErrorNote = styled(Note)`color: #e74c3c;`;
export const Save = styled.button`
  align-self: flex-start;
  padding: 0.7rem 1.2rem; background: ${({ theme }) => theme.colors.red}; border: 1px solid ${({ theme }) => theme.colors.red}; color: #fff;
  font-family: ${({ theme }) => theme.fonts.mono}; font-size: 0.6rem; letter-spacing: 0.2em; text-transform: uppercase; border-radius: 1px; cursor: pointer;
  &:disabled { opacity: 0.5; cursor: not-allowed; }
`;
