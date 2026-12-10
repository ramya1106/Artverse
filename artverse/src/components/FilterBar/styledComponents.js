import styled from 'styled-components';

export const FilterBarWrapper = styled.div`
  position: sticky;
  top: ${({ theme }) => theme.navHeight};
  z-index: 900;
  background: rgba(8, 8, 8, 0.95);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  padding: 0 2rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.md}) {
    padding: 0 1rem;
  }
`;

export const FilterInner = styled.div`
  display: flex;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

// Mobile / Desktop. Same look as the subcategory tabs, a little bigger and set apart by a thin line.
export const DeviceTab = styled.button`
  flex: 1;
  padding: 0.85rem 1.6rem;
  font-size: 0.68rem;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.text : theme.colors.textMuted};
  border-bottom: 2px solid
    ${({ $active, theme }) => ($active ? theme.colors.red : theme.colors.border)};
  font-family: ${({ theme }) => theme.fonts.mono};
  transition: all ${({ theme }) => theme.transitions.fast};
  white-space: nowrap;

  &:hover {
    color: ${({ theme }) => theme.colors.text};
  }
`;

// The line under the Mobile / Desktop tabs: search on the left, subcategory dropdown on the right
export const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0;
`;

export const SearchBox = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
`;

export const SearchIcon = styled.svg`
  position: absolute;
  left: 0.85rem;
  top: 50%;
  width: 14px;
  height: 14px;
  transform: translateY(-50%);
  color: ${({ theme }) => theme.colors.textMuted};
  pointer-events: none;
`;

export const SearchInput = styled.input`
  width: 100%;
  height: 38px;
  padding: 0 2.2rem 0 2.45rem;
  background: ${({ theme }) => theme.colors.surface2};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 1px;
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  outline: none;
  text-overflow: ellipsis;
  transition: border-color ${({ theme }) => theme.transitions.fast};

  &::placeholder { color: ${({ theme }) => theme.colors.textDim}; }
  &:hover { border-color: ${({ theme }) => theme.colors.borderHover}; }
  &:focus { border-color: ${({ theme }) => theme.colors.textMuted}; }

  @media (max-width: ${({ theme }) => theme.breakpoints.sm}) {
    font-size: 13px; /* stops iPhones zooming in when the box is tapped */
    letter-spacing: 0.02em;
  }
`;

export const SearchClear = styled.button`
  position: absolute;
  right: 0.35rem;
  top: 50%;
  width: 28px;
  height: 28px;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colors.textMuted};

  svg { width: 12px; height: 12px; }
  &:hover { color: ${({ theme }) => theme.colors.text}; }
`;

export const SelectWrap = styled.div`
  position: relative;
  flex: none;
  margin-left: auto; /* stays on the right even when there is no search box */
`;

// A real <select>, so it works with the keyboard, screen readers and the phone's own picker
export const SubcategorySelect = styled.select`
  appearance: none;
  -webkit-appearance: none;
  height: 38px;
  min-width: 150px;
  padding: 0 2.1rem 0 0.9rem;
  background: ${({ theme }) => theme.colors.surface2};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 1px;
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.62rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  cursor: pointer;
  outline: none;
  transition: border-color ${({ theme }) => theme.transitions.fast};

  &:hover { border-color: ${({ theme }) => theme.colors.borderHover}; }
  &:focus-visible { border-color: ${({ theme }) => theme.colors.red}; }
  option { background: ${({ theme }) => theme.colors.surface2}; color: ${({ theme }) => theme.colors.text}; text-transform: none; letter-spacing: 0.04em; }

  @media (max-width: ${({ theme }) => theme.breakpoints.sm}) {
    min-width: 0;
    width: 124px;
    padding: 0 1.8rem 0 0.7rem;
    letter-spacing: 0.12em;
    font-size: 0.6rem;
  }
`;

export const SelectChevron = styled.svg`
  position: absolute;
  right: 0.7rem;
  top: 50%;
  width: 12px;
  height: 12px;
  transform: translateY(-50%);
  color: ${({ theme }) => theme.colors.textMuted};
  pointer-events: none;
`;
