import { DEVICES, FILTER_CATEGORIES } from '../../data/artworks';
import {
  FilterBarWrapper,
  FilterInner,
  FilterTab,
  DeviceTab,
} from './styledComponents';

// Two levels: Mobile or Desktop on top, and the subcategories of the one that is chosen below it
const FilterBar = ({ device, onDeviceChange, selectedCategory, onCategoryChange }) => (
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
    <FilterInner>
      {FILTER_CATEGORIES.map((cat) => (
        <FilterTab
          key={cat}
          $active={cat === selectedCategory}
          onClick={() => onCategoryChange(cat)}
        >
          {cat}
        </FilterTab>
      ))}
    </FilterInner>
  </FilterBarWrapper>
);

export default FilterBar;
