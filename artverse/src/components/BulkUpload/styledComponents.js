import styled, { css, keyframes } from 'styled-components';

const spin = keyframes`to { transform: rotate(360deg); }`;
const mono = ({ theme }) => theme.fonts.mono;

export const Screen = styled.section`
  width: 100%;
  max-width: 1500px;
  margin: 0 auto;
  padding: 0 1.25rem 6rem;
  position: relative; /* keeps the screen above the animated page background */
  z-index: 1;
  @media (max-width: ${({ theme }) => theme.breakpoints.md}) { padding: 0 0.75rem 4rem; }
`;

export const Panel = styled.div`
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 2px;
  padding: 1rem 1.25rem;
  margin-bottom: 1rem;
`;

export const DropArea = styled.div`
  border: 1.5px dashed ${({ $dragging, theme }) => ($dragging ? theme.colors.textMuted : theme.colors.border)};
  background: ${({ $dragging, theme }) => ($dragging ? theme.colors.surface3 : theme.colors.surface2)};
  padding: ${({ $compact }) => ($compact ? '0.9rem 1rem' : '3rem 2rem')};
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.6rem;
  text-align: center; cursor: pointer; position: relative; margin-bottom: 1rem; transition: all 0.2s ease;
  &:hover { border-color: ${({ theme }) => theme.colors.textMuted}; background: ${({ theme }) => theme.colors.surface3}; }
`;

export const DropText = styled.p`
  font-family: ${mono}; font-size: 0.68rem; letter-spacing: 0.12em; color: ${({ theme }) => theme.colors.textMuted};
  span { color: ${({ theme }) => theme.colors.red}; }
`;
export const DropHint = styled.p`font-size: 0.58rem; letter-spacing: 0.08em; color: ${({ theme }) => theme.colors.textDim};`;
export const HiddenInput = styled.input`position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%;`;

export const Row = styled.div`
  display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.6rem;
  ${({ $between }) => $between && 'justify-content: space-between;'}
  ${({ $mt }) => $mt && 'margin-top: 0.8rem;'}
`;

export const Btn = styled.button`
  padding: 0.6rem 0.95rem;
  background: ${({ $primary, $danger, theme }) => ($primary ? theme.colors.red : $danger ? 'transparent' : 'transparent')};
  border: 1px solid ${({ $primary, $danger, theme }) => ($primary ? theme.colors.red : $danger ? theme.colors.redDim : theme.colors.borderHover)};
  color: ${({ $primary, theme }) => ($primary ? '#fff' : theme.colors.text)};
  font-family: ${mono}; font-size: 0.58rem; letter-spacing: 0.18em; text-transform: uppercase; border-radius: 1px;
  display: inline-flex; align-items: center; gap: 0.5rem; white-space: nowrap; transition: border-color 0.2s ease, background 0.2s ease;
  &:hover:not(:disabled) { border-color: ${({ theme }) => theme.colors.redBright}; ${({ $primary, theme }) => $primary && `background: ${theme.colors.redBright};`} }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
  &:focus-visible { outline: 1px solid ${({ theme }) => theme.colors.red}; outline-offset: 2px; }
`;

export const SmallBtn = styled(Btn)`padding: 0.4rem 0.6rem; font-size: 0.52rem; letter-spacing: 0.12em;`;

export const Spin = styled.span`
  width: 11px; height: 11px; border: 2px solid rgba(255,255,255,0.25); border-top-color: currentColor; border-radius: 50%;
  display: inline-block; animation: ${spin} 0.7s linear infinite; flex: none;
`;

export const FilterChip = styled.button`
  padding: 0.4rem 0.7rem; border-radius: 999px; font-family: ${mono}; font-size: 0.56rem; letter-spacing: 0.1em; text-transform: uppercase;
  border: 1px solid ${({ $active, theme }) => ($active ? theme.colors.red : theme.colors.border)};
  background: ${({ $active }) => ($active ? 'rgba(192, 57, 43, 0.18)' : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.colors.text : theme.colors.textMuted)};
  &:hover { color: ${({ theme }) => theme.colors.text}; }
  b { font-weight: 500; margin-left: 0.4rem; color: ${({ theme }) => theme.colors.redBright}; }
`;

export const MiniSelect = styled.select`
  background: ${({ theme }) => theme.colors.surface2}; border: 1px solid ${({ theme }) => theme.colors.border}; color: ${({ theme }) => theme.colors.text};
  font-family: ${mono}; font-size: 0.66rem; padding: 0.5rem 0.6rem; border-radius: 1px; outline: none; max-width: 100%;
  &:focus { border-color: ${({ theme }) => theme.colors.textMuted}; }
  &:disabled { opacity: 0.5; }
  option { background: ${({ theme }) => theme.colors.surface}; }
`;

export const MiniInput = styled.input`
  background: ${({ theme }) => theme.colors.surface2}; border: 1px solid ${({ theme }) => theme.colors.border}; color: ${({ theme }) => theme.colors.text};
  font-family: ${mono}; font-size: 0.7rem; padding: 0.5rem 0.6rem; border-radius: 1px; outline: none; min-width: 0; width: 100%;
  &::placeholder { color: ${({ theme }) => theme.colors.textDim}; }
  &:focus { border-color: ${({ theme }) => theme.colors.textMuted}; }
  &:disabled { opacity: 0.55; }
`;

export const Label = styled.label`
  display: inline-flex; align-items: center; gap: 0.45rem; font-family: ${mono}; font-size: 0.58rem; letter-spacing: 0.14em;
  text-transform: uppercase; color: ${({ theme }) => theme.colors.textMuted}; cursor: pointer; user-select: none;
  input { accent-color: ${({ theme }) => theme.colors.red}; }
`;

export const ProgressTrack = styled.div`
  height: ${({ $thin }) => ($thin ? '3px' : '6px')}; background: ${({ theme }) => theme.colors.surface3}; border-radius: 999px; overflow: hidden; width: 100%; margin-top: 0.4rem;
  > div { height: 100%; background: ${({ theme }) => theme.colors.red}; transition: width 0.25s ease; width: ${({ $value }) => Math.round(($value || 0) * 100)}%; }
`;

export const Message = styled.p`
  font-size: 0.68rem; letter-spacing: 0.04em; line-height: 1.5;
  color: ${({ $error, $ok, theme }) => ($error ? '#e74c3c' : $ok ? '#2ecc71' : theme.colors.textMuted)};
`;

export const Muted = styled.span`font-size: 0.6rem; letter-spacing: 0.08em; color: ${({ theme }) => theme.colors.textMuted};`;

export const ConfirmBar = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.red}; background: rgba(192, 57, 43, 0.08); padding: 0.9rem 1.1rem; margin-bottom: 1rem;
  display: flex; flex-wrap: wrap; gap: 0.75rem 1rem; align-items: center; justify-content: space-between;
  p { font-size: 0.72rem; line-height: 1.5; color: ${({ theme }) => theme.colors.text}; }
`;

// The artworks
export const Grid = styled.div`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 0.9rem;
`;
export const List = styled.div`display: flex; flex-direction: column; gap: 0.6rem;`;

const cardBase = css`
  background: ${({ theme }) => theme.colors.surface}; border-radius: 2px; position: relative;
  border: 1px solid ${({ $status, $selected, theme }) => ($selected ? theme.colors.textMuted : $status === 'failed' ? theme.colors.redDim : $status === 'approved' ? 'rgba(46, 204, 113, 0.35)' : theme.colors.border)};
`;

export const Card = styled.article`
  ${cardBase} display: flex; flex-direction: column; overflow: hidden;
`;
export const ListRow = styled.article`
  ${cardBase} display: grid; grid-template-columns: 22px 110px minmax(200px, 1fr) minmax(280px, 1.6fr) auto; gap: 0.9rem; align-items: start; padding: 0.7rem;
  @media (max-width: 1100px) { grid-template-columns: 22px 90px 1fr; > :nth-child(n+4) { grid-column: 1 / -1; } }
`;

export const Thumb = styled.div`
  position: relative; background: ${({ theme }) => theme.colors.surface2}; overflow: hidden; cursor: pointer;
  ${({ $list }) => ($list ? 'width: 110px; aspect-ratio: 1; border-radius: 1px;' : 'height: 210px;')}
  @media (max-width: 1100px) { ${({ $list }) => $list && 'width: 90px;'} }
  img { width: 100%; height: 100%; object-fit: ${({ $list }) => ($list ? 'cover' : 'contain')}; display: block; }
`;
export const ThumbEmpty = styled.div`
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 0.56rem; letter-spacing: 0.14em; color: ${({ theme }) => theme.colors.textDim};
`;
export const SelectBox = styled.input`
  accent-color: ${({ theme }) => theme.colors.red}; width: 16px; height: 16px; cursor: pointer;
  ${({ $overlay }) => $overlay && 'position: absolute; top: 8px; left: 8px; z-index: 2;'}
`;

export const Badge = styled.span`
  display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.55rem; border-radius: 999px; white-space: nowrap;
  font-family: ${mono}; font-size: 0.5rem; letter-spacing: 0.12em; text-transform: uppercase; line-height: 1;
  ${({ $s }) => ({
    analyzing: 'background: rgba(241,196,15,0.14); color: #f1c40f;',
    pending: 'background: rgba(138,130,120,0.18); color: #b5ada0;',
    approved: 'background: rgba(46,204,113,0.16); color: #2ecc71;',
    uploading: 'background: rgba(52,152,219,0.16); color: #5dade2;',
    uploaded: 'background: rgba(46,204,113,0.28); color: #58d68d;',
    failed: 'background: rgba(231,76,60,0.2); color: #ff6b5b;',
  }[$s])}
`;
export const BadgeCorner = styled.div`position: absolute; top: 8px; right: 8px; z-index: 2;`;
export const WarnTag = styled.span`
  font-size: 0.5rem; letter-spacing: 0.1em; text-transform: uppercase; padding: 0.22rem 0.45rem; border: 1px solid rgba(241,196,15,0.4); color: #f1c40f; border-radius: 2px; white-space: nowrap;
`;

export const Body = styled.div`display: flex; flex-direction: column; gap: 0.55rem; padding: ${({ $pad }) => ($pad === 0 ? 0 : '0.75rem')}; min-width: 0;`;
export const FileName = styled.p`font-size: 0.56rem; letter-spacing: 0.06em; color: ${({ theme }) => theme.colors.textDim}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`;
export const TwoCols = styled.div`display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;`;
export const Actions = styled.div`display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center;`;
export const ErrorText = styled.p`font-size: 0.62rem; line-height: 1.4; color: #ff6b5b;`;

// Keywords
export const Chips = styled.div`
  display: flex; flex-wrap: wrap; gap: 0.3rem; align-content: flex-start;
  ${({ $compact }) => ($compact ? 'max-height: 96px; overflow-y: auto; padding-right: 2px;' : '')}
  min-height: 1.6rem;
`;
export const KChip = styled.span`
  display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.24rem 0.3rem 0.24rem 0.55rem; border-radius: 2px; font-family: ${mono}; font-size: 0.62rem; line-height: 1.2; white-space: nowrap;
  color: ${({ theme }) => theme.colors.text}; background: rgba(192, 57, 43, 0.14);
  border: 1px ${({ $uncertain }) => ($uncertain ? 'dashed #f1c40f' : 'solid rgba(192, 57, 43, 0.6)')};
  button { color: inherit; opacity: 0.65; font-size: 0.85rem; line-height: 1; padding: 0 0.2rem; &:hover:not(:disabled) { opacity: 1; } }
  .label { cursor: ${({ $uncertain }) => ($uncertain ? 'pointer' : 'default')}; }
`;
export const AiNote = styled.p`font-size: 0.56rem; letter-spacing: 0.06em; color: ${({ theme }) => theme.colors.textDim}; line-height: 1.4;`;

export const Pager = styled.div`display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.6rem; margin: 1.25rem 0;`;

// Edit window
export const Overlay = styled.div`
  position: fixed; inset: 0; z-index: 1000; background: rgba(0, 0, 0, 0.8); display: flex; align-items: center; justify-content: center; padding: 1rem;
`;
export const Modal = styled.div`
  background: ${({ theme }) => theme.colors.surface}; border: 1px solid ${({ theme }) => theme.colors.borderHover}; border-radius: 2px;
  width: min(1100px, 100%); max-height: 100%; overflow-y: auto; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 1.25rem; padding: 1.25rem;
  @media (max-width: 800px) { grid-template-columns: 1fr; }
`;
export const BigPreview = styled.div`
  background: ${({ theme }) => theme.colors.surface2}; display: flex; align-items: center; justify-content: center; min-height: 260px; max-height: 70vh;
  img { max-width: 100%; max-height: 70vh; object-fit: contain; display: block; }
`;
