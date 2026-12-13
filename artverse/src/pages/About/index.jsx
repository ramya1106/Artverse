import { Link } from 'react-router-dom';
import InfoPage from '../../components/InfoPage';
import { Section, SectionTitle, List, SocialList } from '../../components/InfoPage/styledComponents';
import { TAGLINE, REDOWNLOAD_DAYS, INSTAGRAM_URL, TWITTER_URL, YOUTUBE_URL, KOFI_URL } from '../../data/site';

const About = () => (
  <InfoPage
    metaTitle="About Artverse — Premium Digital Art"
    metaDescription="Artverse is a digital art and wallpaper gallery with free and premium artwork for mobile and desktop."
    eyebrow="About"
    title="About Artverse"
    lead={`“${TAGLINE}”`}
  >
    <Section>
      <SectionTitle>What Artverse is</SectionTitle>
      <p>
        Artverse is a creator-owned art platform: a personal gallery of digital art and wallpapers, owned and run by
        its creator. You can browse the collection, preview
        each piece, and download it to use on your own phone or computer. There is nothing to sign up for.
      </p>
    </Section>

    <Section>
      <SectionTitle>Why it exists</SectionTitle>
      <p>
        Good digital art deserves a good place to be seen, and a good wallpaper should be easy to find and
        easy to download. Artverse brings the two together: a gallery you can explore by device (Mobile or
        Desktop) and by category, and search by keyword, with every piece ready to download.
      </p>
    </Section>

    <Section>
      <SectionTitle>Curated by one creator</SectionTitle>
      <p>
        Every piece in the gallery is selected and published by Artverse’s creator. There are no public
        uploads, and Artverse is not a marketplace for other sellers. What you may and may not do with the
        artwork is explained in our <Link to="/terms">Terms &amp; Conditions</Link>.
      </p>
    </Section>

    <Section>
      <SectionTitle>Free and premium artwork</SectionTitle>
      <List>
        <li><strong>Free artwork</strong> can be downloaded at no cost, with no account.</li>
        <li>
          <strong>Premium artwork</strong> is bought one piece at a time. Its preview carries an Artverse
          watermark, and you can always download a watermarked copy for free. Paying removes the watermark:
          after a purchase you can download the clean original again and again for {REDOWNLOAD_DAYS} days.
          Payments are handled securely by Razorpay.
        </li>
        <li><strong>Live wallpapers</strong> (short looping videos) are free.</li>
      </List>
    </Section>

    <Section>
      <SectionTitle>A good experience for browsing and downloading</SectionTitle>
      <p>
        We want finding and saving artwork to be simple: a clean gallery that works on phones, tablets and
        desktops, previews before you download, and no account needed. If something does not
        work as it should, please tell us on the <Link to="/contact">Contact page</Link>.
      </p>
    </Section>

    <Section>
      <SectionTitle>Follow Artverse</SectionTitle>
      <SocialList>
        <li><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a></li>
        <li><a href={TWITTER_URL} target="_blank" rel="noopener noreferrer">X / Twitter</a></li>
        <li><a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer">YouTube</a></li>
        <li><a href={KOFI_URL} target="_blank" rel="noopener noreferrer">Ko-fi</a></li>
      </SocialList>
      <p>
        Questions, feedback or a copyright concern? Visit <Link to="/contact">Contact Us</Link>. How we handle
        information is explained in the <Link to="/privacy-policy">Privacy Policy</Link>.
      </p>
    </Section>
  </InfoPage>
);

export default About;
