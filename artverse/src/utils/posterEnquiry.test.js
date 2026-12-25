import test from 'node:test';
import assert from 'node:assert/strict';
import { posterEnquiryLink, generalPosterEnquiryLink, posterGmailLink } from './posterEnquiry.js';
import { CONTACT_EMAIL } from '../data/site.js';

test('the poster enquiry has the support address, the title in the subject and the real share link in the body', () => {
  const url = new URL(posterEnquiryLink({ _id: 'abc', ref: 'sunset-1', title: 'Sunset & Sky' }, 'https://artversestore.in').replace('mailto:', 'http://x/'));
  assert.equal(decodeURIComponent(url.pathname.slice(1)), CONTACT_EMAIL);
  assert.equal(url.searchParams.get('subject'), 'Wall Poster Enquiry \u2013 Sunset & Sky');
  const body = url.searchParams.get('body');
  assert.ok(body.includes('Artwork: Sunset & Sky'));
  assert.ok(body.includes('Artwork link: https://artversestore.in/artwork/sunset-1'));
  assert.ok(body.startsWith('Hello Artverse Team,'));
  assert.ok(body.endsWith('Thank you!'));
});

test('no prices or delivery promises in the email texts', () => {
  const all = decodeURIComponent(posterEnquiryLink({ _id: '1', title: 'A' }, 'https://x.in') + generalPosterEnquiryLink());
  assert.ok(!/[₹$]|price|cost|rate|discount|deliver|ship/i.test(all));
});

test('the Gmail fallback carries the same address, subject and link', () => {
  const url = new URL(posterGmailLink({ _id: '1', ref: 'a-1', title: 'Sky' }, 'https://artversestore.in'));
  assert.equal(url.origin, 'https://mail.google.com');
  assert.equal(url.searchParams.get('to'), CONTACT_EMAIL);
  assert.equal(url.searchParams.get('su'), 'Wall Poster Enquiry \u2013 Sky');
  assert.ok(url.searchParams.get('body').includes('https://artversestore.in/artwork/a-1'));
});
