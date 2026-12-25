// src/App.jsx

import { useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { theme } from './styles/theme';
import GlobalStyles from './styles/GlobalStyles';
import { AuthProvider } from './context/AuthContext';
import { PricingProvider, usePricing } from './context/PricingContext';
import CountryGate, { GateLoading } from './components/CountryGate';
import ArtworkPage from './pages/ArtworkPage';
import AnimatedBackground from './components/AnimatedBackground';
import Home  from './pages/Home';
import Admin from './pages/Admin';
import About from './pages/About';
import Contact from './pages/Contact';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Terms from './pages/Terms';
import SeasonalTheme from './themes/SeasonalTheme';
import { trackPageView } from './utils/analytics';

// A new page opens at its top. A link with #section is left to the home page, which scrolls to it.
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => { if (!hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }, [pathname, hash]);
  return null;
};

// Page views for moves between pages inside the app. The first page of a visit is sent by the GA4 tag in Google Tag
// Manager, so it is skipped here (no double count). The admin area is never reported.
const PageViewTracker = () => {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (pathname.startsWith('/admin')) return undefined;
    const t = setTimeout(() => trackPageView(pathname), 150); // lets the page set its title first
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
};

// The country prompt comes before everything a visitor sees, but only when the server could not detect the country.
// The admin area never needs a region, so it is not held back. If the server cannot be reached the pages open as usual
// (they show their own errors) instead of leaving the visitor on a blank screen.
const RegionGate = ({ children }) => {
  const { pathname } = useLocation();
  const { loaded, failed, needsChoice } = usePricing();
  if (pathname.startsWith('/admin')) return children;
  if (!loaded && !failed) return <GateLoading />;
  if (needsChoice) return <CountryGate />;
  return children;
};

const App = () => (
  <BrowserRouter
    future={{
      v7_startTransition: true,
      v7_relativeSplatPath: true,
    }}
  >
    <ThemeProvider theme={theme}>
      <GlobalStyles />
      <ScrollToTop />
      <PageViewTracker />
      <AnimatedBackground />
      <AuthProvider>
        <PricingProvider>
        <RegionGate>
        <SeasonalTheme />
        <Routes>
          <Route path="/"      element={<Home />}  />
          <Route path="/wallpapers/:device" element={<Home />} />
          <Route path="/wallpapers/:device/:category" element={<Home />} />
          <Route path="/artwork/:ref" element={<ArtworkPage />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/about"          element={<About />} />
          <Route path="/contact"        element={<Contact />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms"          element={<Terms />} />
        </Routes>
        </RegionGate>
        </PricingProvider>
      </AuthProvider>
    </ThemeProvider>
  </BrowserRouter>
);

export default App;