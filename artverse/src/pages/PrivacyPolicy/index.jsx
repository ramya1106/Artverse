import { Link } from 'react-router-dom';
import InfoPage from '../../components/InfoPage';
import { Section, SectionTitle, SubTitle, List, Callout, Toc, TocTitle, Placeholder } from '../../components/InfoPage/styledComponents';
import { CONTACT_EMAIL, POLICIES_UPDATED } from '../../data/site';

const SECTIONS = [
  ['about', 'About this policy'],
  ['collect', 'What we collect'],
  ['storage', 'Cookies and browser storage'],
  ['analytics', 'Statistics and analytics'],
  ['payments', 'Payments with Razorpay'],
  ['r2', 'Artwork storage with Cloudflare R2'],
  ['downloads', 'Downloads and purchase history'],
  ['third-parties', 'Third-party services and sharing'],
  ['advertising', 'Advertising'],
  ['consent', 'Cookie preferences and consent'],
  ['retention', 'How long we keep information'],
  ['security', 'Security'],
  ['rights', 'Your rights and choices'],
  ['children', 'Children'],
  ['changes', 'Changes to this policy'],
  ['contact', 'Contact'],
];

const Email = () => (CONTACT_EMAIL
  ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  : <Placeholder>[Support email address: add before publishing]</Placeholder>);

const PrivacyPolicy = () => (
  <InfoPage
    metaTitle="Privacy Policy - Artverse"
    metaDescription="How Artverse handles information: what is collected when you browse, download or buy artwork, which services we use, and your choices."
    eyebrow="Legal"
    title="Privacy Policy"
    lead="What Artverse collects, why, and what you can do about it."
    updated={POLICIES_UPDATED}
  >
    <Toc aria-label="On this page">
      <TocTitle>On this page</TocTitle>
      <ol>
        {SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}
      </ol>
    </Toc>

    <Section id="about">
      <SectionTitle>1. About this policy</SectionTitle>
      <p>
        This policy describes how Artverse (“we”, “us”) handles information when you visit the Artverse
        website, browse its artwork, download free artwork or buy premium artwork. It is written from how the
        website actually works today.
      </p>
      <Callout>
        <p>
          <strong>In short:</strong> Artverse has no accounts, sign-in or sign-up for visitors, and no forms that
          ask for your name or email. We do not ask for your payment details, because payments are taken by
          Razorpay. We keep simple counts of views and downloads, and a small record of each purchase. At the time
          of writing, Artverse does not show third-party advertising (see section 9).
        </p>
      </Callout>
    </Section>

    <Section id="collect">
      <SectionTitle>2. What we collect</SectionTitle>

      <SubTitle>Information you give us</SubTitle>
      <List>
        <li>
          <strong>Search words.</strong> When you search the gallery, the words you type are sent to our server so
          it can find matching artwork. We do not save them in our database. Our hosting provider’s standard
          request logs may include them (see section 8).
        </li>
        <li>
          <strong>Emails to us.</strong> If you write to us, we receive your email address and what you tell us,
          and we use it to answer you.
        </li>
        <li>
          <strong>Payment details.</strong> You enter these with Razorpay, not with us (see section 5).
        </li>
      </List>

      <SubTitle>Information collected automatically</SubTitle>
      <List>
        <li>
          <strong>Website visits.</strong> Each time a page of the website is loaded, your browser tells our
          server, which adds one to a total visit count. The count is just a number. Requests that look like
          automated robots are not counted.
        </li>
        <li>
          <strong>Artwork views.</strong> To avoid counting the same person many times, your browser makes a random
          anonymous ID the first time you visit and keeps it in its local storage (see section 3). When you open an
          artwork, this ID is sent to our server, which turns it into a scrambled value (a keyed hash) and saves that
          value with the artwork and the time. We cannot read the original ID back from it. These rows are only
          needed for a short time and are deleted after about a day. If your browser does not provide the ID, a
          hash of your IP address and browser details is used instead. Your IP address itself is not saved in our
          database.
        </li>
        <li>
          <strong>Free downloads.</strong> To count a download once per person per artwork per day, our server saves
          a record with the artwork, the date (India time) and a hash made from your IP address and browser
          details. The IP address itself is not saved.
        </li>
        <li>
          <strong>Request limits.</strong> Your IP address is used briefly, in the server’s memory only, to slow
          down scripts that make too many requests. It is forgotten when the server restarts.
        </li>
      </List>

      <SubTitle>What we do not collect</SubTitle>
      <p>
        We do not ask for or store your name, email address, phone number or address through the website, and we do not
        store your card details, bank credentials or UPI PIN.
      </p>
    </Section>

    <Section id="storage">
      <SectionTitle>3. Cookies and browser storage</SectionTitle>
      <p>
        Artverse itself does not set cookies. It does use your browser’s local storage for two small, practical things:
      </p>
      <List>
        <li>
          <code>artverse_visitor_id</code>: the random anonymous ID described in section 2. It holds no personal
          information.
        </li>
        <li>
          <code>artverse_purchases</code>: if you buy premium artwork, this remembers which artwork you bought and
          its Razorpay payment reference, so you can download it again from the same browser. It is only a
          convenience. Our server checks its own purchase record every time.
        </li>
      </List>
      <p>
        The site owner’s private admin area keeps a login token in the browser’s session storage. Visitors never use it.
      </p>
      <p>
        Other companies whose services load on the website (for example Razorpay’s checkout, Cloudflare, Cloudinary
        and Google Fonts, see section 8) may set their own cookies or similar technologies, under their own policies.
        We do not control these.
      </p>
    </Section>

    <Section id="analytics">
      <SectionTitle>4. Statistics and analytics</SectionTitle>
      <p>
        Artverse does not use a third-party analytics service such as Google Analytics. We keep our own simple counts: the
        total number of website visits, the number of views and downloads of each artwork, and the total number of
        downloads. The follower count shown on the website is a number the site owner enters by hand. The site owner can also see
        totals of purchases in a private dashboard. None of these counts shows who you are.
      </p>
    </Section>

    <Section id="payments">
      <SectionTitle>5. Payments with Razorpay</SectionTitle>
      <p>
        Premium artwork is paid for through Razorpay. When you press the pay button, the website loads
        Razorpay’s checkout from Razorpay’s servers, and you enter your payment details directly with Razorpay.
        Razorpay collects and processes them under its own terms and privacy policy (see
        {' '}<a href="https://razorpay.com/privacy-policy/" target="_blank" rel="noopener noreferrer">Razorpay’s privacy policy</a>).
        Artverse does not store your card details, bank credentials or UPI PIN.
      </p>
      <p>For each purchase attempt, our database keeps:</p>
      <List>
        <li>the Razorpay order ID and, once paid, the Razorpay payment ID;</li>
        <li>the artwork it is for;</li>
        <li>the amount, the currency, any refunded amount, and the status (for example created, paid, failed, refunded);</li>
        <li>the date and time the order was made and the payment confirmed.</li>
      </List>
      <p>
        We do not save your name or email in this record. Razorpay may hold such details itself, according to its
        own policy. Razorpay also sends our server notifications about payments and refunds, and our server uses
        them to keep the purchase record correct.
      </p>
    </Section>

    <Section id="r2">
      <SectionTitle>6. Artwork storage with Cloudflare R2</SectionTitle>
      <p>
        The artwork files (the original files, the preview images and videos, and the watermarked copies) are stored with
        Cloudflare R2, a storage service from Cloudflare. The originals are kept in private storage. When you view
        artwork or download a file, your browser requests it from storage that Cloudflare runs, so Cloudflare receives
        the technical details of that request, such as your IP address and browser, in order to deliver the file. Links to private files
        are created by our server for each request. Cloudflare handles this under its own policy (see
        {' '}<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflare’s privacy policy</a>).
      </p>
    </Section>

    <Section id="downloads">
      <SectionTitle>7. Downloads and purchase history</SectionTitle>
      <List>
        <li>
          <strong>Free artwork:</strong> a download is recorded as described in section 2. It is not linked to a name,
          an email or an account.
        </li>
        <li>
          <strong>Watermarked copies of premium artwork:</strong> recorded the same way as free downloads.
        </li>
        <li>
          <strong>Purchased artwork:</strong> after a payment, you can download the clean copy again for 30 days. To allow
          that, our server looks up your payment reference in its purchase record each time. The first download of a
          paid artwork is recorded with the payment reference.
        </li>
      </List>
      <p>
        Because there are no accounts, there is no “purchase history” page. Your purchase record is identified by the
        Razorpay payment reference, which is why we ask for it if you contact us about a payment.
      </p>
    </Section>

    <Section id="third-parties">
      <SectionTitle>8. Third-party services and sharing</SectionTitle>
      <p>
        We use the following services to run Artverse. They receive the information they need to do their job, and
        handle it under their own policies.
      </p>
      <List>
        <li><strong>Razorpay</strong>: payment processing (section 5).</li>
        <li><strong>Cloudflare R2</strong>: storing and delivering artwork files (section 6).</li>
        <li>
          <strong>Cloudinary</strong>: delivers the two large images in the top (hero) section of the home page. The artwork itself is not delivered by Cloudinary. Your browser requests those images from
          Cloudinary’s servers (see <a href="https://cloudinary.com/privacy" target="_blank" rel="noopener noreferrer">Cloudinary’s privacy policy</a>).
        </li>
        <li>
          <strong>Google Fonts</strong>: the website’s fonts are loaded from Google’s servers, so Google receives
          your IP address and browser details to deliver them.
        </li>
        <li>
          <strong>Render</strong>: hosts the website and its server. Like most hosts, it may keep standard server
          logs, such as IP addresses and requested addresses, under its own policy.
        </li>
        <li>
          <strong>Database hosting</strong>: the purchase records and counts described above are stored in our database,
          run by a hosting provider.
        </li>
        <li>
          <strong>Instagram, X, YouTube and Ko-fi</strong>: the website only links to our pages there. If you follow a link,
          that service’s own policy applies.
        </li>
      </List>
      <p>
        We do not sell the information described in this policy. We may disclose information if the law requires it, or
        to protect our rights and the safety of users and the website. Some of these providers may process information
        in countries other than your own.
      </p>
    </Section>

    <Section id="advertising">
      <SectionTitle>9. Advertising</SectionTitle>
      <Callout>
        <p>
          <strong>Current status:</strong> Artverse does not currently show third-party advertisements and has not added
          advertising code to the website. We plan to apply to advertising providers, such as Google AdSense. This section
          explains what will apply if and when advertising is switched on. We will update this policy, and its date, at that time.
        </p>
      </Callout>
      <List>
        <li>
          Third-party advertising partners may use cookies, device identifiers or similar technologies to show and measure
          advertisements, and to limit how often you see the same one.
        </li>
        <li>
          These partners process information under their own privacy policies, not this one, and we do not have access to the
          cookies they set. Google, for example, explains how it uses information from sites that use its services at
          {' '}<a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">policies.google.com/technologies/partner-sites</a>.
        </li>
        <li>
          <strong>Personalised ads</strong> use information about your earlier visits to this and other websites, to choose
          ads that may interest you. <strong>Non-personalised ads</strong> are chosen from the content of the page, your
          approximate location and similar information, not from your browsing history.
        </li>
        <li>
          Where the law requires it (for example in the European Economic Area, the United Kingdom and Switzerland), we will
          ask for your consent before personalised advertising cookies are used, and you will be able to change your choice at any time.
        </li>
        <li>
          You can manage personalised advertising from Google in
          {' '}<a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a>, and
          from many other advertisers at
          {' '}<a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">aboutads.info/choices</a>.
          Your browser settings can also block or delete cookies.
        </li>
      </List>
    </Section>

    <Section id="consent">
      <SectionTitle>10. Cookie preferences and consent</SectionTitle>
      <p>
        Today Artverse sets no cookies of its own and shows no advertising, so there is no cookie banner. The two items of local
        storage in section 3 only make the website work as you would expect (counting a view once and remembering your purchase).
      </p>
      <p>
        You can control browser storage yourself. In your browser settings you can block or delete cookies and site data. Deleting
        the site data for Artverse removes <code>artverse_visitor_id</code> and <code>artverse_purchases</code>; you will then be counted
        as a new visitor, and that browser will no longer remember your purchases. Your purchase record on our server is not
        affected, so contact us if you need help with a download.
      </p>
      <p>
        When advertising is added, we will put a consent and preferences tool on the website where the law requires one, before
        non-essential advertising cookies are used.
      </p>
    </Section>

    <Section id="retention">
      <SectionTitle>11. How long we keep information</SectionTitle>
      <List>
        <li><strong>Artwork view rows</strong> (hashed): deleted after about a day.</li>
        <li><strong>Download records and counts</strong>: kept as statistics. They contain no name or email.</li>
        <li>
          <strong>Purchase records</strong>: kept, because we need them to give you your downloads, handle refunds and disputes,
          and keep accounting records. We do not currently delete them automatically.
        </li>
        <li><strong>Emails to us</strong>: kept for as long as needed to deal with your message and any follow-up.</li>
        <li><strong>Browser storage</strong>: stays in your browser until you delete it.</li>
        <li><strong>Provider logs</strong>: kept by those providers under their own policies.</li>
      </List>
    </Section>

    <Section id="security">
      <SectionTitle>12. Security</SectionTitle>
      <p>These are the protections we have actually built into the website:</p>
      <List>
        <li>Payment details are entered through Razorpay’s checkout, and Artverse does not store your card details, bank credentials or UPI PIN.</li>
        <li>Our server checks each payment with Razorpay before it counts, and checks the purchase record each time a clean copy of premium artwork is requested.</li>
        <li>Original artwork files are kept in private storage and handed out through links created by our server.</li>
        <li>Visitor identifiers are saved only as keyed hashes, not as raw IDs or IP addresses.</li>
        <li>The admin area is protected by a login.</li>
      </List>
      <p>No website can promise perfect security, and we cannot promise it either.</p>
    </Section>

    <Section id="rights">
      <SectionTitle>13. Your rights and choices</SectionTitle>
      <p>
        Because we hold almost no information that identifies you, there is little to look up. Depending on where you live
        (for example under India’s Digital Personal Data Protection Act, 2023, or the GDPR in Europe and the UK) you may have
        the right to ask what we hold about you, to have it corrected or deleted, to withdraw consent, and to complain to a
        data protection authority.
      </p>
      <p>
        To ask about your information, for example a payment record, write to <Email /> and give your payment reference.
        We may need to keep some records (such as payments) where we need them for legal, tax or dispute reasons. You can also
        use the browser controls described in section 10.
      </p>
    </Section>

    <Section id="children">
      <SectionTitle>14. Children</SectionTitle>
      <p>
        Artverse is not aimed at children and we do not knowingly collect personal information from them. If you think a child has
        sent us personal information, please contact us and we will delete it.
      </p>
    </Section>

    <Section id="changes">
      <SectionTitle>15. Changes to this policy</SectionTitle>
      <p>
        When Artverse changes how it handles information, for example by adding advertising, we will update this page and the date
        at the top. Please check it from time to time.
      </p>
    </Section>

    <Section id="contact">
      <SectionTitle>16. Contact</SectionTitle>
      <p>
        Questions about this policy? Write to <Email />, or see the <Link to="/contact">Contact page</Link>. The rules for using the
        website are in the <Link to="/terms">Terms &amp; Conditions</Link>.
      </p>
    </Section>
  </InfoPage>
);

export default PrivacyPolicy;
