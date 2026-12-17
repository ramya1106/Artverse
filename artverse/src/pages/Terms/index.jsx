import { Link } from 'react-router-dom';
import InfoPage from '../../components/InfoPage';
import { Section, SectionTitle, List, Callout, Toc, TocTitle, Placeholder } from '../../components/InfoPage/styledComponents';
import { CONTACT_EMAIL, POLICIES_UPDATED, REDOWNLOAD_DAYS } from '../../data/site';

const SECTIONS = [
  ['using', 'Using Artverse'],
  ['free', 'Free artwork'],
  ['premium', 'Premium artwork and purchases'],
  ['payments', 'Payments with Razorpay'],
  ['access', `The ${REDOWNLOAD_DAYS}-day download access`],
  ['use', 'What you may do with artwork'],
  ['ownership', 'Copyright and ownership'],
  ['publishing', 'Selection and publishing of artwork'],
  ['infringement', 'Copyright complaints and removal'],
  ['prohibited', 'What you may not do'],
  ['availability', 'Availability of the website'],
  ['refunds', 'Refunds, cancellations and disputes'],
  ['liability', 'Our responsibility'],
  ['changes', 'Changes'],
  ['law', 'Governing law'],
  ['contact', 'Contact'],
];

const Email = () => (CONTACT_EMAIL
  ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  : <Placeholder>[Support email address: add before publishing]</Placeholder>);

const Terms = () => (
  <InfoPage
    metaTitle="Terms & Conditions - Artverse"
    metaDescription="The terms for using Artverse: free and premium artwork, payments, the 30-day download access, permitted use, copyright and content removal."
    eyebrow="Legal"
    title="Terms &amp; Conditions"
    lead="The rules for using Artverse, in plain language."
    updated={POLICIES_UPDATED}
  >
    <Toc aria-label="On this page">
      <TocTitle>On this page</TocTitle>
      <ol>
        {SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}
      </ol>
    </Toc>

    <Section id="using">
      <SectionTitle>1. Using Artverse</SectionTitle>
      <p>
        Artverse is a creator-owned art platform, owned and operated by its creator. In these Terms, “Artverse”, “we” and “us” mean
        Artverse and its owner. By using the Artverse website you agree to these Terms and to our <Link to="/privacy-policy">Privacy Policy</Link>. If you do
        not agree, please do not use the website. You can browse, search, preview and download artwork without an account. You agree
        to use the website lawfully, to give us accurate information if you contact us, and to follow section 10.
      </p>
    </Section>

    <Section id="free">
      <SectionTitle>2. Free artwork</SectionTitle>
      <p>
        Artwork marked as free (including live wallpapers) can be downloaded at no charge and with no account. Free does not mean
        the artwork belongs to you: section 6 and section 7 explain what you may do with it. To keep the website fair for everyone,
        we may limit how many download requests can be made in a short time.
      </p>
    </Section>

    <Section id="premium">
      <SectionTitle>3. Premium artwork and purchases</SectionTitle>
      <List>
        <li>Premium artwork is bought one piece at a time. There is no subscription and no account.</li>
        <li>The preview of premium artwork carries an Artverse watermark. You may download a watermarked copy for free.</li>
        <li>Buying a piece gives you the right to download the clean copy (without the watermark) of that piece, for the period in section 5.</li>
        <li>
          The price is set by Artverse, depends on the country you are in (it is shown in Indian rupees (₹) in India and in your local currency where we offer one), and is shown in the checkout before you pay. Prices can change.
          The price you pay is the one shown at checkout for your purchase.
        </li>
      </List>
    </Section>

    <Section id="payments">
      <SectionTitle>4. Payments with Razorpay</SectionTitle>
      <p>
        Payments for premium artwork are made through Razorpay. Payment details are entered through Razorpay’s checkout. Artverse does not store your
        card details, bank credentials or UPI PIN. Razorpay processes payments under its own terms and privacy policy. A purchase is complete only when Razorpay confirms the payment and our server verifies it; only then
        is the clean download unlocked. If you close the checkout before paying, nothing is bought. If you were charged but did not get
        your download, contact us with your payment reference (see section 12 and the <Link to="/contact">Contact page</Link>).
      </p>
    </Section>

    <Section id="access">
      <SectionTitle>5. The {REDOWNLOAD_DAYS}-day download access</SectionTitle>
      <List>
        <li>
          After a successful payment you can download the clean copy of that artwork as many times as you need for
          {' '}<strong>{REDOWNLOAD_DAYS} days</strong>, counted from when the payment was verified.
        </li>
        <li>After {REDOWNLOAD_DAYS} days, the clean download for that purchase is no longer available. Please save your file within this time.</li>
        <li>
          Access belongs to the payment and to that one artwork. It does not unlock other artwork. If a payment is refunded in full,
          the access ends.
        </li>
        <li>
          For convenience, your browser remembers your purchase, so you can download again from the same browser. If you clear your
          browser data or use another device, keep your Razorpay payment reference and contact us if you need help.
        </li>
        <li>
          Later changes to these Terms or to prices do not shorten the {REDOWNLOAD_DAYS} days of a purchase you have already made.
        </li>
      </List>
    </Section>

    <Section id="use">
      <SectionTitle>6. What you may do with artwork</SectionTitle>
      <p>
        Artwork available on Artverse is intended for personal use, such as setting it as wallpaper on your own devices. Downloading or purchasing
        artwork does not transfer its copyright or ownership to you.
      </p>
      <p>
        Unless the artwork page or Artverse states otherwise, please do not use artwork commercially, sell or redistribute it, upload it to other
        platforms, or claim it as your own.
      </p>
      <p>If you would like to use an artwork for another purpose, please <Link to="/contact">contact us</Link> first.</p>
    </Section>

    <Section id="ownership">
      <SectionTitle>7. Copyright and ownership</SectionTitle>
      <p>
        <strong>The artwork.</strong> The copyright and ownership of an individual artwork are separate from your right to view or download it.
        Viewing, downloading or buying an artwork does not transfer any copyright or ownership to you. If you believe something on Artverse is used
        without permission, see section 9.
      </p>
      <p>
        <strong>The website.</strong> The Artverse name and logo, the design of the website and its own text belong to Artverse
        and may not be copied without permission. Third-party names and logos, such as Razorpay, Instagram, X, YouTube and Ko-fi, belong to their owners.
      </p>
    </Section>

    <Section id="publishing">
      <SectionTitle>8. Selection and publishing of artwork</SectionTitle>
      <p>
        All artwork on Artverse is selected and published by Artverse’s owner. Artverse does not accept public uploads or submissions from
        visitors, and it is not a marketplace for other sellers or creators. Artwork can be added, changed or removed at any time.
      </p>
    </Section>

    <Section id="infringement">
      <SectionTitle>9. Copyright complaints and removal</SectionTitle>
      <p>
        If you think artwork on Artverse infringes your rights, please write to <Email /> with the details listed on the
        {' '}<Link to="/contact">Contact page</Link>: who you are, what the work is and how you can show it is yours, where it appears on
        Artverse, and a statement that you believe in good faith that its use is not authorised and that your information is accurate.
        We will review the request, and we may remove the artwork while we do. We may also ask you for more information.
      </p>
    </Section>

    <Section id="prohibited">
      <SectionTitle>10. What you may not do</SectionTitle>
      <List>
        <li>Use the website unlawfully, or in a way that harms Artverse or other visitors.</li>
        <li>Scrape the website, or download artwork in bulk with scripts or other automated tools.</li>
        <li>Get around or tamper with the watermark, the payment process, the download limits or the download access rules, or use a payment reference that is not yours or not real.</li>
        <li>Try to reach private storage, the admin area, or other people’s information.</li>
        <li>Overload or disrupt the website, or add malicious code to it.</li>
        <li>Pretend to be someone else, or misrepresent who made an artwork or where it came from.</li>
      </List>
      <p>We may block access for anyone who does these things.</p>
    </Section>

    <Section id="availability">
      <SectionTitle>11. Availability of the website</SectionTitle>
      <p>
        We work to keep Artverse available, but we cannot promise that it will always be uninterrupted or error free. It can be unavailable
        for maintenance or because of a problem with us or with a service we rely on, such as hosting, storage or payments. Features,
        artwork and categories can be added, changed or removed at any time.
      </p>
    </Section>

    <Section id="refunds">
      <SectionTitle>12. Refunds, cancellations and disputes</SectionTitle>
      <p>
        <strong>Cancelling.</strong> You can cancel before paying by closing the checkout. Once a payment is confirmed, it cannot be
        cancelled directly through the website.
      </p>
      <p>
        <strong>Problems with a payment.</strong> If you were charged but could not download the artwork, were charged more than once for the
        same purchase, received an incorrect or defective file, or believe a payment was made in error, please contact us with your
        Razorpay payment reference (starting with <code>pay_</code>), the artwork name, and the transaction date.
      </p>
      <p>
        We will review the issue and, where a refund is approved, process it through Razorpay to the original payment method. The time taken
        for the refund to appear depends on the payment method and your bank.
      </p>
      <p>
        <strong>Refund policy.</strong> Since Artverse provides digital artwork with download access, purchases are generally non-refundable once
        download access has been successfully provided. We do not normally offer refunds for changes of mind or personal preferences after access
        has been granted.
      </p>
      <p>
        However, refund requests involving duplicate payments, failed or unavailable downloads, defective or materially incorrect files, or other
        genuine payment or delivery issues will be reviewed individually. Refunds will be provided where appropriate and as required under
        applicable consumer protection laws.
      </p>
      <p>If a full refund is issued, the download entitlement associated with that purchase will be revoked.</p>
      <p>
        <strong>Disputes.</strong> Please contact us first so we can investigate and try to resolve the issue. You may also raise a payment
        dispute with your bank or through Razorpay's applicable process.
      </p>
    </Section>

    <Section id="liability">
      <SectionTitle>13. Our responsibility</SectionTitle>
      <p>
        We do our best to keep Artverse working properly and to provide a reliable experience. However, occasional interruptions, technical errors or
        temporary unavailability may occur, including due to services provided by third parties.
      </p>
      <p>
        To the extent permitted by applicable law, Artverse is not responsible for losses arising from circumstances beyond its reasonable control.
        Nothing in these Terms limits any rights or responsibilities that cannot legally be excluded.
      </p>
    </Section>

    <Section id="changes">
      <SectionTitle>14. Changes</SectionTitle>
      <p>
        We may update these Terms, and change or end website features. The date at the top shows when they were last changed. Using the website after a
        change means you accept the new Terms. Purchases you have already made are covered by section 5.
      </p>
    </Section>

    <Section id="law">
      <SectionTitle>15. Governing law</SectionTitle>
      <p>
        These Terms & Conditions are governed by the applicable laws of India.
      </p>
    </Section>

    <Section id="contact">
      <SectionTitle>16. Contact</SectionTitle>
      <p>
        Questions about these Terms or the website: write to <Email /> or visit the <Link to="/contact">Contact page</Link>.
      </p>
    </Section>
  </InfoPage>
);

export default Terms;
