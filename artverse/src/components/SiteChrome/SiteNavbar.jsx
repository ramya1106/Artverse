// The navbar for the information pages. It looks the same as the home page navbar, its links lead back to
// the home page sections. (The home page keeps its own navbar, whose links scroll.)
import { Link } from 'react-router-dom';
import { Navbar, NavLogo, NavLinks, NavLink, NavCta } from './styledComponents';
import { INSTAGRAM_URL } from '../../data/site';
import LogoA from './LogoA';

const SiteNavbar = () => (
  <Navbar>
    <NavLogo as={Link} to="/"><LogoA />RT<span>V</span>ERSE</NavLogo>
    <NavLinks>
      <NavLink className="nav-text-link" as={Link} to="/#gallery-section">Gallery</NavLink>
      <NavLink className="nav-text-link" as={Link} to="/#latest-drops">Drops</NavLink>
      <NavLink className="nav-text-link" as={Link} to="/about">About</NavLink>
      <NavCta href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</NavCta>
    </NavLinks>
  </Navbar>
);

export default SiteNavbar;
