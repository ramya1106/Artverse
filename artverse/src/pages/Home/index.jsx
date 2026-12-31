import WallPosterPromo from '../../components/WallPosterPromo';
import { trackEvent, searchTermFor } from '../../utils/analytics';
import { useState, useCallback, useEffect, useRef } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import Hero        from '../../components/Hero';
import StatsBar    from '../../components/StatsBar';
import LatestDrops from '../../components/LatestDrops';
import FilterBar   from '../../components/FilterBar';
import Gallery     from '../../components/Gallery';
import Pagination  from '../../components/Pagination';
import SiteFooter  from '../../components/SiteChrome/SiteFooter';
import LogoA       from '../../components/SiteChrome/LogoA';
import usePageMeta from '../../hooks/usePageMeta';
import { INSTAGRAM_URL, HOME_TITLE, HOME_DESCRIPTION } from '../../data/site';
import { parseWallpaperParams, wallpaperPath, listingMeta } from '../../utils/seo';
import { ITEMS_PER_PAGE, SUBCATEGORIES, DEFAULT_SORT } from '../../data/artworks';
import {
  PageWrapper,
  Navbar, NavLogo, NavLinks, NavLink, NavCta,
  StatsDivider,
  GalleryAnchor,
} from './styledComponents';

// Smooth scroll to a section. The offset is the height of the fixed navbar.
const scrollTo = (id, offset = 56) => {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: 'smooth' });
};

const Home = () => {
  // /wallpapers/mobile and /wallpapers/mobile/top are the home page opened on that device and category (these are the addresses
  // search engines are given for the listings). On / the page starts on Mobile and All, as it always did.
  const listing = parseWallpaperParams(useParams());
  const [device,           setDevice]           = useState(listing?.device || 'Mobile');
  const [selectedCategory, setSelectedCategory] = useState(listing?.category || 'All');
  const [sort,             setSort]             = useState(DEFAULT_SORT); // Most Viewed on every load and refresh
  const [currentPage,      setCurrentPage]      = useState(1);
  const [totalArtworks,    setTotalArtworks]    = useState(0);
  // searchText is what is in the box. searchQuery is what the gallery searches for, it follows the text after
  // a short pause so the server is not asked after every key.
  const [searchText,  setSearchText]  = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const searchTimer = useRef(null);

  // Changing the device, the category, the sort or the search always goes back to page 1
  const handleSortChange = useCallback((value) => {
    setSort(value);
    setCurrentPage(1);
  }, []);
  const handleCategoryChange = useCallback((cat) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  }, []);
  // Moving from one listing address to another (a footer link) keeps this page mounted, so follow the address
  useEffect(() => {
    if (!listing) return;
    setDevice(listing.device);
    setSelectedCategory(listing.category);
    setCurrentPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listing?.device, listing?.category]);

  const meta = listing ? listingMeta(listing) : { title: HOME_TITLE, description: HOME_DESCRIPTION };
  usePageMeta(meta.title, meta.description, listing ? wallpaperPath(listing.device, listing.category) : '/');

  // The subcategory stays if the other device has it too, otherwise it goes back to All
  const handleDeviceChange = useCallback((d) => {
    setDevice(d);
    setSelectedCategory((cat) => (SUBCATEGORIES[d].includes(cat) ? cat : 'All'));
    setCurrentPage(1);
  }, []);

  const lastSearchSent = useRef('');
  const applySearch = useCallback((text) => {
    clearTimeout(searchTimer.current);
    const term = searchTermFor(text);
    if (term && term !== lastSearchSent.current) trackEvent('search', { search_term: term }); // GA4's own search event
    lastSearchSent.current = term || '';
    setSearchQuery(text.trim()); // both are set together, so the gallery loads once
    setCurrentPage(1);
  }, []);
  const handleSearchChange = useCallback((text) => {
    setSearchText(text);
    clearTimeout(searchTimer.current);
    if (!text.trim()) applySearch(''); // clearing the box shows everything straight away
    else searchTimer.current = setTimeout(() => applySearch(text), 350);
  }, [applySearch]);
  useEffect(() => () => clearTimeout(searchTimer.current), []);

  // If the last page no longer exists (fewer artworks than before), go to the last one that does
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(totalArtworks / ITEMS_PER_PAGE));
    if (currentPage > lastPage) setCurrentPage(lastPage);
  }, [totalArtworks, currentPage]);

  // Links from the other pages come here with #gallery-section or #latest-drops. The sections above the gallery
  // load after the page opens and can move it, so the scroll is repeated once if it is not at the section yet.
  const { hash } = useLocation();
  useEffect(() => {
    // A wallpaper address (/wallpapers/mobile, /wallpapers/desktop/...) opens at the gallery, not at the hero
    const id = hash.replace('#', '') || (listing ? 'gallery-section' : '');
    if (!id) return undefined;
    const first = setTimeout(() => scrollTo(id), 150);
    const second = setTimeout(() => {
      const el = document.getElementById(id);
      if (el && Math.abs(el.getBoundingClientRect().top - 56) > 80) scrollTo(id);
    }, 1200);
    return () => { clearTimeout(first); clearTimeout(second); };
  }, [hash, listing?.device, listing?.category]);

  return (
    <PageWrapper>

      {/* Navbar */}
      <Navbar>
        <NavLogo onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <LogoA />RT<span>V</span>ERSE
        </NavLogo>
        <NavLinks>
          <NavLink className="nav-text-link" as="button" onClick={() => scrollTo('gallery-section')}>Gallery</NavLink>
          <NavLink className="nav-text-link" as="button" onClick={() => scrollTo('latest-drops')}>Drops</NavLink>
          <NavLink className="nav-text-link" as="button" onClick={() => scrollTo('site-footer')}>About</NavLink>
          <NavCta href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
            Instagram
          </NavCta>
        </NavLinks>
      </Navbar>

      {/* Hero */}
      <Hero
        onExplore={() => scrollTo('gallery-section')}
        onInstagram={() => window.open(INSTAGRAM_URL, '_blank')}
      />

      <StatsDivider />

      {/* Stats */}
      <StatsBar />

      {/* Latest drops */}
      <div id="latest-drops">
        <LatestDrops />
      </div>

      {/* Gallery */}
      <GalleryAnchor id="filterbar-anchor" />
      <div id="gallery-section">
        <FilterBar
          device={device}
          onDeviceChange={handleDeviceChange}
          selectedCategory={selectedCategory}
          onCategoryChange={handleCategoryChange}
          sort={sort}
          onSortChange={handleSortChange}
          searchValue={searchText}
          onSearchChange={handleSearchChange}
          onSearchSubmit={applySearch}
        />
        <Gallery
          device={device}
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
          sort={sort}
          currentPage={currentPage}
          onTotalChange={setTotalArtworks}
          onClearSearch={() => handleSearchChange('')}
        />
      </div>

      <Pagination
        totalItems={totalArtworks}
        currentPage={currentPage}
        onPageChange={setCurrentPage}
      />

      {/* Wall poster enquiry, just above the footer */}
      <WallPosterPromo />

      {/* Footer (shared with the information pages) */}
      <SiteFooter onScrollTo={scrollTo} />

    </PageWrapper>
  );
};

export default Home;
