import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEml } from '../src/parse/eml';
import { fixture } from './helpers';

test('reads headers, encoded subjects and address groups', async () => {
  const mail = await parseEml(fixture('newsletter.eml'));
  assert.equal(mail.format, 'eml');
  assert.equal(mail.subject, 'Zion Docs 1.0.3 is out – what’s new 🎉');
  assert.deepEqual(mail.from, { name: 'Zion Tech', address: 'hello@example.com' });
  assert.deepEqual(mail.to.map((a) => a.address), ['amara@example.org', 'kasun@example.org']);
  assert.equal(mail.cc[0].address, 'sudith@example.net');
  assert.equal(mail.cc[0].name, 'සුදිත');
  assert.deepEqual(mail.replyTo, [{ name: '', address: 'support@example.com' }]);
  assert.equal(mail.date, '2026-12-21T08:35:00.000Z');
  assert.ok(mail.headers.some((h) => h.name === 'Message-ID' && h.value === '<release-103@example.com>'));
  assert.ok(mail.headers.some((h) => h.name === 'Subject' && h.value === mail.subject));
});

test('embeds cid images and lists only real attachments', async () => {
  const mail = await parseEml(fixture('newsletter.eml'));
  assert.ok(mail.html?.includes('src="data:image/png;base64,iVBOR'));
  assert.ok(!mail.html?.includes('cid:'));
  const listed = mail.attachments.filter((a) => !a.inline);
  assert.deepEqual(listed.map((a) => [a.filename, a.mimeType]), [['release-notes.pdf', 'application/pdf']]);
  assert.equal(new TextDecoder().decode(listed[0].content.subarray(0, 5)), '%PDF-');
  assert.ok(mail.text?.includes('Zion Docs 1.0.3 is out.'));
});

test('decodes older character sets', async () => {
  const mail = await parseEml(fixture('plain.eml'));
  assert.equal(mail.subject, 'Café meeting');
  assert.ok(mail.text?.includes('at the café at 10?'));
  assert.equal(mail.html, undefined);
  assert.deepEqual(mail.to, [{ name: '', address: 'amara@example.org' }]);
});

test('keeps forwarded emails as attachments that can be opened again', async () => {
  const mail = await parseEml(fixture('forwarded.eml'));
  assert.equal(mail.attachments.length, 1);
  const [forwarded] = mail.attachments;
  assert.equal(forwarded.mimeType, 'message/rfc822');
  assert.equal(forwarded.filename, 'Café meeting.eml');
  const inner = await parseEml(forwarded.content);
  assert.equal(inner.subject, 'Café meeting');
});

test('lists every real attachment of a typical team email', async () => {
  const mail = await parseEml(fixture('team-update.eml'));
  assert.deepEqual(
    mail.attachments.filter((a) => !a.inline).map((a) => [a.filename, a.mimeType]),
    [['Q4 summary.pdf', 'application/pdf'], ['team-photo.jpg', 'image/jpeg'], ['kick-off.ics', 'text/calendar']],
  );
  assert.equal(mail.attachments.filter((a) => a.inline).length, 1);
});
