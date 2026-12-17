import styled from 'styled-components';

const mono = ({ theme }) => theme.fonts.mono;
export const Wrap = styled.div`display: flex; flex-direction: column; gap: 1.4rem;`;
export const H = styled.h3`font-family: ${mono}; font-size: 0.62rem; letter-spacing: 0.28em; text-transform: uppercase; color: ${({ theme }) => theme.colors.textMuted}; font-weight: 400;`;
export const P = styled.p`font-family: ${mono}; font-size: 0.64rem; line-height: 1.8; letter-spacing: 0.04em; color: ${({ theme }) => theme.colors.textMuted};`;
export const Err = styled(P)`color: #e74c3c;`;
export const Ok = styled(P)`color: #27ae60;`;
export const TableWrap = styled.div`overflow-x: auto; border: 1px solid ${({ theme }) => theme.colors.border};`;
export const Table = styled.table`
  width: 100%; border-collapse: collapse; font-family: ${mono}; font-size: 0.68rem; min-width: 520px;
  th { text-align: left; font-weight: 400; font-size: 0.54rem; letter-spacing: 0.22em; text-transform: uppercase; color: ${({ theme }) => theme.colors.textMuted}; padding: 0.7rem 0.8rem; border-bottom: 1px solid ${({ theme }) => theme.colors.border}; }
  td { padding: 0.6rem 0.8rem; border-bottom: 1px solid ${({ theme }) => theme.colors.border}; color: ${({ theme }) => theme.colors.text}; vertical-align: middle; }
  tr:last-child td { border-bottom: 0; }
  td.num, th.num { text-align: right; }
`;
export const Change = styled.span`color: ${({ $dir, theme }) => ($dir > 0 ? '#e0a040' : $dir < 0 ? '#27ae60' : theme.colors.textMuted)};`;
export const Field = styled.input`
  background: ${({ theme }) => theme.colors.surface2}; border: 1px solid ${({ theme }) => theme.colors.border}; color: ${({ theme }) => theme.colors.text};
  font-family: ${mono}; font-size: 0.75rem; padding: 0.55rem 0.7rem; border-radius: 1px; width: 100%; max-width: 130px; outline: none;
  &:focus { border-color: ${({ theme }) => theme.colors.textMuted}; }
  &:disabled { opacity: 0.6; }
`;
export const CurrencySelect = styled.select`
  background: ${({ theme }) => theme.colors.surface2}; border: 1px solid ${({ theme }) => theme.colors.border}; color: ${({ theme }) => theme.colors.text};
  font-family: ${mono}; font-size: 0.7rem; padding: 0.5rem; border-radius: 1px;
`;
export const Row = styled.div`display: flex; flex-wrap: wrap; align-items: center; gap: 0.7rem;`;
export const Btn = styled.button`
  padding: 0.85rem 1.3rem; border-radius: 1px; cursor: pointer; font-family: ${mono}; font-size: 0.6rem; letter-spacing: 0.18em; text-transform: uppercase;
  background: ${({ $primary, theme }) => ($primary ? theme.colors.red : 'transparent')};
  border: 1px solid ${({ $primary, theme }) => ($primary ? theme.colors.red : theme.colors.border)};
  color: ${({ $primary, theme }) => ($primary ? '#fff' : theme.colors.text)};
  &:hover:not(:disabled) { border-color: ${({ theme }) => theme.colors.borderHover}; }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
`;
export const Question = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.red}; background: ${({ theme }) => theme.colors.surface2}; padding: 1.1rem 1.2rem; display: flex; flex-direction: column; gap: 0.9rem;
  strong { font-family: ${({ theme }) => theme.fonts.serif}; font-weight: 400; font-size: 1.15rem; line-height: 1.35; color: ${({ theme }) => theme.colors.text}; }
`;
export const History = styled.ul`list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.4rem; font-family: ${mono}; font-size: 0.6rem; color: ${({ theme }) => theme.colors.textMuted};`;
