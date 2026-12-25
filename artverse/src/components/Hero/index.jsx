import { useRef } from 'react';
import {
  HeroSection,
  HeroLeft,
  HeroEyebrow,
  HeroTitle,
  HeroBody,
  HeroActions,
  PrimaryButton,
  GhostButton,
  HeroRight,
} from './styledComponents';
import HeroBackground from './HeroBackground';

const Hero = ({ onExplore, onInstagram }) => {
  const heroRef = useRef(null);
  const copyRef = useRef(null);

  return (
    <HeroSection ref={heroRef}>
      <HeroBackground heroRef={heroRef} copyRef={copyRef} />

      <HeroLeft ref={copyRef}>
        <HeroEyebrow>Premium Digital Art</HeroEyebrow>
        <HeroTitle>
          Original art,
          <strong>Uncompromised.</strong>
        </HeroTitle>
        <HeroBody>
  Discover stunning digital artworks and immersive wallpapers, crafted to bring your screen to life. Explore your favourite worlds, find your aesthetic, and make every pixel yours.
  <br /><br />
  Interested in high-quality wall posters? Contact us at{" "}
  <a href="mailto:artverse.ai.99@gmail.com">artverse.ai.99@gmail.com</a> for enquiries.
</HeroBody>
        <HeroActions>
          <PrimaryButton onClick={onExplore}>Explore Gallery</PrimaryButton>
          <GhostButton onClick={onInstagram}>Instagram</GhostButton>
        </HeroActions>
      </HeroLeft>

      <HeroRight aria-hidden="true" />
    </HeroSection>
  );
};

export default Hero;