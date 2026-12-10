import styled from 'styled-components';

export const PickerWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-bottom: 1.5rem;
`;

// The line that opens and closes the list of keywords
export const PickerHeader = styled.button`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.9rem 1rem;
  background: ${({ theme }) => theme.colors.surface2};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 1px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.58rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  text-align: left;
  transition: border-color 0.2s ease;

  span { flex: 1; }
  em { font-style: normal; color: ${({ theme }) => theme.colors.textDim}; letter-spacing: 0.15em; }

  &:hover:not(:disabled) { border-color: ${({ theme }) => theme.colors.borderHover}; }
  &:focus-visible { outline: 1px solid ${({ theme }) => theme.colors.red}; outline-offset: 2px; }
`;

export const HeaderCount = styled.span`
  flex: none !important;
  color: ${({ theme }) => theme.colors.redBright};
  letter-spacing: 0.15em;
`;

export const Chevron = styled.svg`
  width: 12px;
  height: 12px;
  flex: none;
  transition: transform 0.2s ease;
  transform: rotate(${({ $open }) => ($open ? '180deg' : '0')});
`;

// Always visible, so the admin can see what is chosen without opening the list
export const SelectedArea = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  min-height: 2rem;
  align-items: center;
`;

export const SelectedEmpty = styled.span`
  font-size: 0.66rem;
  letter-spacing: 0.08em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const chipBase = `
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.38rem 0.7rem;
  border-radius: 2px;
  font-size: 0.66rem;
  letter-spacing: 0.06em;
  line-height: 1.2;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
`;

export const Chip = styled.button`
  ${chipBase}
  font-family: ${({ theme }) => theme.fonts.mono};
  background: ${({ $selected }) => ($selected ? 'rgba(192, 57, 43, 0.18)' : 'transparent')};
  border: 1px solid ${({ $selected, theme }) => ($selected ? theme.colors.red : theme.colors.border)};
  color: ${({ $selected, theme }) => ($selected ? theme.colors.text : theme.colors.textMuted)};

  &:hover:not(:disabled) {
    border-color: ${({ $selected, theme }) => ($selected ? theme.colors.redBright : theme.colors.borderHover)};
    color: ${({ theme }) => theme.colors.text};
  }
  &:focus-visible { outline: 1px solid ${({ theme }) => theme.colors.red}; outline-offset: 2px; }
`;

// A chosen keyword in the selected area, clicking it removes it
export const RemovableChip = styled(Chip).attrs({ $selected: true })`
  span { font-size: 0.9rem; line-height: 1; opacity: 0.7; }
  &:hover:not(:disabled) span { opacity: 1; }
`;

export const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  max-height: 320px;
  overflow-y: auto;
`;

export const GroupName = styled.div`
  font-size: 0.54rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 0.5rem;
`;

export const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`;

export const CustomRow = styled.div`
  display: flex;
  gap: 0.5rem;
`;

export const CustomInput = styled.input`
  flex: 1;
  min-width: 0;
  background: ${({ theme }) => theme.colors.surface2};
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.72rem;
  padding: 0.65rem 0.8rem;
  border-radius: 1px;
  outline: none;
  transition: border-color 0.2s ease;

  &::placeholder { color: ${({ theme }) => theme.colors.textDim}; }
  &:focus { border-color: ${({ theme }) => theme.colors.textMuted}; }
`;

export const AddButton = styled.button`
  padding: 0 1.1rem;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderHover};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.6rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  transition: border-color 0.2s ease, opacity 0.2s ease;

  &:hover:not(:disabled) { border-color: ${({ theme }) => theme.colors.red}; }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
`;

export const Hint = styled.p`
  color: #e74c3c;
  font-size: 0.65rem;
  letter-spacing: 0.05em;
`;
