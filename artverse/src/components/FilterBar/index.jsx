import { DEVICES, SUBCATEGORIES, SORT_OPTIONS } from '../../data/artworks';
import {
  FilterBarWrapper,
  FilterInner,
  DeviceTab,
  ControlsRow,
  SearchBox,
  SearchIcon,
  SearchInput,
  SearchClear,
  SelectGroup,
  SelectWrap,
  SortLabel,
  SubcategorySelect,
  SelectChevron,
} from './styledComponents';

// Two levels: Mobile or Desktop as tabs on top. Under them, on one line, the search box (when onSearchChange
// is given) and on the right a dropdown with the subcategories of the chosen one, and (when onSortChange is given)
// the "Sort by" dropdown.
//
// searchValue is the text in the box right now. The page decides when to search (after a short pause).
const FilterBar = ({
  device, onDeviceChange,
  selectedCategory, onCategoryChange,
  sort, onSortChange,
  searchValue = '', onSearchChange, onSearchSubmit,
}) => (
  <FilterBarWrapper>
    <FilterInner>
      {DEVICES.map((d) => (
        <DeviceTab
          key={d}
          $active={d === device}
          onClick={() => onDeviceChange(d)}
        >
          {d}
        </DeviceTab>
      ))}
    </FilterInner>

    <ControlsRow>
      {onSearchChange && (
        <SearchBox role="search">
          <SearchIcon viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </SearchIcon>
          <SearchInput
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && onSearchSubmit) onSearchSubmit(searchValue); }}
            placeholder="Search title, category or keyword"
            aria-label="Search artworks"
            maxLength={80}
          />
          {searchValue && (
            <SearchClear type="button" onClick={() => onSearchChange('')} aria-label="Clear search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
            </SearchClear>
          )}
        </SearchBox>
      )}

      <SelectGroup>
      {onSortChange && (
        <SelectWrap $sort>
          <SortLabel>Sort by</SortLabel>
          <SubcategorySelect
            $sort
            value={sort}
            onChange={(e) => onSortChange(e.target.value)}
            aria-label="Sort by"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </SubcategorySelect>
          <SelectChevron viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></SelectChevron>
        </SelectWrap>
      )}
      <SelectWrap>
        <SubcategorySelect
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label="Subcategory"
        >
          {(SUBCATEGORIES[device] || SUBCATEGORIES.Mobile).map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </SubcategorySelect>
        <SelectChevron viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></SelectChevron>
      </SelectWrap>
      </SelectGroup>
    </ControlsRow>
  </FilterBarWrapper>
);

export default FilterBar;
