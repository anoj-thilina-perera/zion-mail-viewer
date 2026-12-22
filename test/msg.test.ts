import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOutlookMsg, parseMail } from '../src/parse';
import { parseMsg } from '../src/parse/msg';
import { fixture } from './helpers';

test('reads sender, recipients, date and plain body', async () => {
  const mail = await parseMsg(fixture('plain.msg'));
  assert.equal(mail.format, 'msg');
  assert.equal(mail.subject, 'Quarterly report – Q4 ✓');
  assert.deepEqual(mail.from, { name: 'Nimal Perera', address: 'nimal@example.com' });
  assert.equal(mail.sender, undefined);
  assert.deepEqual(mail.to.map((a) => a.name), ['Kasun Silva', 'Amaya Fernando']);
  assert.deepEqual(mail.cc, [{ name: 'Ruwan Jayasuriya', address: 'ruwan@example.com' }]);
  assert.equal(mail.date, '2026-12-18T09:30:00.000Z');
  assert.equal(mail.html, undefined);
  assert.match(mail.text ?? '', /Costs stayed flat/);
});

test('decodes the HTML body and embeds inline pictures', async () => {
  const mail = await parseMsg(fixture('html-inline.msg'));
  assert.ok(mail.html?.includes('data:image/png;base64,iVBOR'));
  assert.ok(!mail.html?.includes('cid:'));
  const listed = mail.attachments.filter((a) => !a.inline);
  assert.deepEqual(listed.map((a) => [a.filename, a.mimeType]), [['notes.txt', 'text/plain']]);
  assert.match(new TextDecoder().decode(listed[0].content), /^Q4 notes/);
});

test('takes the HTML body out of RTF when that is all there is', async () => {
  const mail = await parseMsg(fixture('rtf-only.msg'));
  assert.match(mail.html ?? '', /<h1>Quarterly update<\/h1>/);
  assert.match(mail.html ?? '', /<a href="https:\/\/example.org">the plan<\/a>/);
});

test('attached Outlook emails can be opened again', async () => {
  const mail = await parseMsg(fixture('embedded.msg'));
  assert.equal(mail.attachments.length, 1);
  const [attached] = mail.attachments;
  assert.equal(attached.filename, 'Forwarded: Meeting notes.msg');
  assert.equal(attached.mimeType, 'application/vnd.ms-outlook');
  assert.ok(isOutlookMsg(attached.content));
  const inner = await parseMail(attached.content);
  assert.equal(inner.subject, 'Meeting notes');
  assert.equal(inner.from?.name, 'Kasun Silva');
});

test('picks the reader from the file contents, not the name', async () => {
  assert.equal((await parseMail(fixture('plain.msg'))).format, 'msg');
  assert.equal((await parseMail(fixture('plain.eml'))).format, 'eml');
});
