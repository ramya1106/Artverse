import { Link } from 'react-router-dom';
import InfoPage from '../../components/InfoPage';
import { Section, SectionTitle, CardGrid, Card, SocialList, Callout, Placeholder } from '../../components/InfoPage/styledComponents';
import { CONTACT_EMAIL, INSTAGRAM_URL, TWITTER_URL, YOUTUBE_URL, KOFI_URL } from '../../data/site';

// The support email lives in data/site.js. Until it is filled in, a clearly marked placeholder is shown
// instead of a link, so nothing invented is ever published.
const EmailLink = () => (CONTACT_EMAIL
  ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  : <Placeholder>[Support email address: add before publishing]</Placeholder>);

const Contact = () => (
  <InfoPage
    metaTitle="Contact Artverse"
    metaDescription="Contact Artverse for general enquiries, technical support, payment and download questions, or copyright and content removal requests."
    eyebrow="Contact"
    title="Contact Us"
    lead="We are happy to hear from you."
  >
    <Section>
      <SectionTitle>Email</SectionTitle>
      <p>Write to us at <EmailLink /> and tell us what your message is about, so it reaches the right place.</p>
      <p>
        Please do not send card numbers, UPI PINs, passwords or other payment secrets by email. We never need them.
      </p>
    </Section>

    <Section>
      <SectionTitle>How we can help</SectionTitle>
      <CardGrid>
        <Card>
          <h3>General enquiries</h3>
          <p>Questions about Artverse, feedback, suggestions, or working with us.</p>
        </Card>
        <Card>
          <h3>Technical support</h3>
          <p>
            Something not loading or not working? Tell us the page, the device and browser you use, and what
            you expected to happen. A screenshot helps.
          </p>
        </Card>
        <Card>
          <h3>Payments &amp; downloads</h3>
          <p>
            For a payment or a premium download, include your Razorpay payment reference (it starts with
            “pay_”), the artwork, and the date and time of payment.
          </p>
          <p>See the <Link to="/terms">Terms &amp; Conditions</Link> for how premium downloads work.</p>
        </Card>
        <Card>
          <h3>Copyright &amp; content removal</h3>
          <p>
            If you believe artwork on Artverse is yours or infringes your rights, send us the details listed
            below. Our <Link to="/terms">Terms</Link> explain how we handle these requests.
          </p>
        </Card>
      </CardGrid>
    </Section>

    <Section>
      <SectionTitle>Reporting a copyright concern</SectionTitle>
      <p>So we can look into it quickly, please include:</p>
      <ul style={{ margin: '0 0 1rem 1.25rem' }}>
        <li>your name and contact details;</li>
        <li>what the work is and proof that you own it or are allowed to act for the owner;</li>
        <li>where it appears on Artverse (device section, category, and a screenshot or a description of the artwork);</li>
        <li>a statement that you believe in good faith that its use on Artverse is not authorised;</li>
        <li>a statement that the information you give is accurate.</li>
      </ul>
      <Callout>
        <p>
          We take rights seriously. A complete request lets us review it properly and, where it is justified,
          remove the artwork.
        </p>
      </Callout>
    </Section>

    <Section>
      <SectionTitle>Find us online</SectionTitle>
      <SocialList>
        <li><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a></li>
        <li><a href={TWITTER_URL} target="_blank" rel="noopener noreferrer">X / Twitter</a></li>
        <li><a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer">YouTube</a></li>
        <li><a href={KOFI_URL} target="_blank" rel="noopener noreferrer">Ko-fi</a></li>
      </SocialList>
      <p>
        Social media is good for following new artwork. For anything involving a payment or a rights concern,
        please use email so that the details stay private.
      </p>
    </Section>
  </InfoPage>
);

export default Contact;
