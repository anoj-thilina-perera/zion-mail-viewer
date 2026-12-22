// Generate small Outlook .msg (OLE compound file / [MS-OXMSG]) test fixtures.
// Run with: node scripts/make-msg-fixtures.mjs
import CFB from 'cfb';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(rootDir, 'test', 'fixtures');

const PT_LONG = 0x0003;
const PT_SYSTIME = 0x0040;
const PT_UNICODE = 0x001f;
const PT_BINARY = 0x0102;

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}

function unicodeBytes(str) {
  // MS-OXMSG string properties are UTF-16LE without a trailing NUL.
  return Buffer.from(str, 'utf16le');
}

function addStream(cfb, filePath, content) {
  // Use absolute paths: cfb_add's duplicate check falls back to basename
  // matching for unprefixed names, which would overwrite nested streams such
  // as recipient __properties_version1.0 streams with the root one.
  if (!filePath.startsWith('/')) filePath = `/${filePath}`;
  CFB.utils.cfb_add(cfb, filePath, Buffer.isBuffer(content) ? content : Buffer.from(content), {
    unsafe: true,
  });
}

function storagePath(storage, fileName) {
  if (!storage) return fileName;
  return storage.endsWith('/') ? `${storage}${fileName}` : `${storage}/${fileName}`;
}

function addUnicodeProp(cfb, storage, propId, value) {
  addStream(cfb, storagePath(storage, `__substg1.0_${propId}001F`), unicodeBytes(value));
}

function addBinaryProp(cfb, storage, propId, value) {
  addStream(cfb, storagePath(storage, `__substg1.0_${propId}0102`), value);
}

function filetimeEntry(propId, isoDate) {
  const ms = Date.parse(isoDate);
  if (Number.isNaN(ms)) throw new Error(`Bad date: ${isoDate}`);
  const fileTime = (BigInt(ms) + 11644473600000n) * 10000n;
  const entry = Buffer.alloc(16);
  entry.writeUInt32LE(((propId << 16) | PT_SYSTIME) >>> 0, 0);
  entry.writeUInt32LE(0, 4); // flags
  entry.writeBigUInt64LE(fileTime, 8);
  return entry;
}

function longEntry(propId, value) {
  const entry = Buffer.alloc(16);
  entry.writeUInt32LE(((propId << 16) | PT_LONG) >>> 0, 0);
  entry.writeUInt32LE(0, 4); // flags
  entry.writeUInt32LE(value >>> 0, 8);
  return entry;
}

function topLevelPropertiesStream(fixedEntries, recipientCount, attachmentCount) {
  const header = Buffer.alloc(32);
  // Reserved (8 bytes) at 0; Next Recipient ID at 8; Next Attachment ID at 12;
  // Reserved (8 bytes) at 16; Next Transfer ID at 24; Reserved (4 bytes) at 28.
  header.writeUInt32LE(recipientCount + 1, 8);
  header.writeUInt32LE(attachmentCount + 1, 12);
  header.writeUInt32LE(0, 24);
  return Buffer.concat([header, ...fixedEntries]);
}

function embeddedPropertiesStream(fixedEntries, recipientCount, attachmentCount) {
  const header = Buffer.alloc(24);
  // Reserved (8 bytes) at 0; Next Recipient ID at 8; Next Attachment ID at 12;
  // Reserved (8 bytes) at 16.
  header.writeUInt32LE(recipientCount + 1, 8);
  header.writeUInt32LE(attachmentCount + 1, 12);
  return Buffer.concat([header, ...fixedEntries]);
}

function recipAttachmentPropertiesStream(fixedEntries) {
  // Recipient/attachment properties streams have an 8-byte Reserved header.
  return Buffer.concat([Buffer.alloc(8), ...fixedEntries]);
}

function addNameId(cfb) {
  // Three empty streams are enough for a valid __nameid_version1.0 storage.
  const base = '__nameid_version1.0';
  addStream(cfb, `${base}/__substg1.0_00020102`, Buffer.alloc(0));
  addStream(cfb, `${base}/__substg1.0_00030102`, Buffer.alloc(0));
  addStream(cfb, `${base}/__substg1.0_00040102`, Buffer.alloc(0));
}

function addRecipient(cfb, storageBase, index, { name, email, type }) {
  const storage = `${storageBase}__recip_version1.0_#${index.toString(16).padStart(8, '0')}`;
  addUnicodeProp(cfb, storage, '3001', name);
  addUnicodeProp(cfb, storage, '3003', email);
  addUnicodeProp(cfb, storage, '39FE', email);
  addUnicodeProp(cfb, storage, '3002', 'SMTP');
  addStream(
    cfb,
    `${storage}/__properties_version1.0`,
    recipAttachmentPropertiesStream([longEntry(0x0c15, type)])
  );
  return storage;
}

function addAttachment(cfb, storageBase, index, att) {
  const storage = `${storageBase}__attach_version1.0_#${index.toString(16).padStart(8, '0')}`;
  const entries = [longEntry(0x3705, att.method)];
  if (att.fileName) addUnicodeProp(cfb, storage, '3707', att.fileName);
  if (att.fileNameShort) addUnicodeProp(cfb, storage, '3704', att.fileNameShort);
  if (att.displayName) addUnicodeProp(cfb, storage, '3001', att.displayName);
  if (att.mimeTag) addUnicodeProp(cfb, storage, '370E', att.mimeTag);
  if (att.contentId) addUnicodeProp(cfb, storage, '3712', att.contentId);
  if (att.data) addBinaryProp(cfb, storage, '3701', att.data);
  addStream(cfb, `${storage}/__properties_version1.0`, recipAttachmentPropertiesStream(entries));
  return storage;
}

function setCommonMessageProps(cfb, storageBase, msg) {
  addUnicodeProp(cfb, storageBase, '001A', msg.messageClass ?? 'IPM.Note');
  addUnicodeProp(cfb, storageBase, '0037', msg.subject);
  addUnicodeProp(cfb, storageBase, '0C1A', msg.senderName);
  addUnicodeProp(cfb, storageBase, '0C1F', msg.senderEmail);
  addUnicodeProp(cfb, storageBase, '5D01', msg.senderEmail);
  addUnicodeProp(cfb, storageBase, '0042', msg.senderName);
  if (msg.displayTo) addUnicodeProp(cfb, storageBase, '0E04', msg.displayTo);
  if (msg.displayCc) addUnicodeProp(cfb, storageBase, '0E03', msg.displayCc);
  if (msg.headers) addUnicodeProp(cfb, storageBase, '007D', msg.headers);
}

function saveCfb(cfb, fileName) {
  const buf = CFB.write(cfb, { type: 'buffer', fileType: 'cfb' });
  const target = path.join(outDir, fileName);
  fs.writeFileSync(target, Buffer.from(buf));
  return { fileName, bytes: buf.length };
}

// --- Tiny 2x2 PNG built with zlib (no external image data) ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makeTinyPng() {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0); // width 2
  ihdr.writeUInt32BE(2, 4); // height 2
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  // Two rows, each with filter byte 0. Pixels: red, green / blue, white.
  const raw = Buffer.from([
    0, 255, 0, 0, 0, 128, 0,
    0, 0, 0, 255, 255, 255, 255,
  ]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- 1. plain.msg ---
function makePlain() {
  const cfb = CFB.utils.cfb_new();
  addNameId(cfb);

  const subject = 'Quarterly report – Q4 ✓';
  const sender = 'Nimal Perera';
  const senderEmail = 'nimal@example.com';
  const date = '2026-12-18T09:30:00Z';

  setCommonMessageProps(cfb, '', {
    subject,
    senderName: sender,
    senderEmail,
    displayTo: 'Kasun Silva; Amaya Fernando',
    displayCc: 'Ruwan Jayasuriya',
    headers: [
      `From: ${sender} <${senderEmail}>`,
      'To: Kasun Silva <kasun@example.com>, Amaya Fernando <amaya@example.org>',
      'Cc: Ruwan Jayasuriya <ruwan@example.com>',
      `Subject: ${subject}`,
      'Date: Fri, 18 Dec 2026 09:30:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      '',
    ].join('\r\n'),
  });
  addUnicodeProp(
    cfb,
    '',
    '1000',
    'Revenue grew steadily in Q4.\r\n\r\nCosts stayed flat through December.'
  );

  addRecipient(cfb, '', 0, { name: 'Kasun Silva', email: 'kasun@example.com', type: 1 });
  addRecipient(cfb, '', 1, { name: 'Amaya Fernando', email: 'amaya@example.org', type: 1 });
  addRecipient(cfb, '', 2, { name: 'Ruwan Jayasuriya', email: 'ruwan@example.com', type: 2 });

  addStream(
    cfb,
    '__properties_version1.0',
    topLevelPropertiesStream(
      [filetimeEntry(0x0e06, date), filetimeEntry(0x0039, date)],
      3,
      0
    )
  );
  return saveCfb(cfb, 'plain.msg');
}

// --- 2. html-inline.msg ---
function makeHtmlInline() {
  const cfb = CFB.utils.cfb_new();
  addNameId(cfb);

  const subject = 'Q4 report with inline logo';
  const sender = 'Nimal Perera';
  const senderEmail = 'nimal@example.com';
  const date = '2026-12-18T10:05:00Z';

  setCommonMessageProps(cfb, '', {
    subject,
    senderName: sender,
    senderEmail,
    displayTo: 'Kasun Silva',
    displayCc: 'Amaya Fernando',
  });

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Q4 report</title></head>
<body>
<h1>Q4 report</h1>
<p>See the <b>logo</b> below and the attached notes.</p>
<p><img src="cid:logo@example" alt="Example logo" width="2" height="2"></p>
</body>
</html>
`;
  addUnicodeProp(cfb, '', '1000', 'Plain text fallback: Q4 report with logo and attached notes.');
  addBinaryProp(cfb, '', '1013', Buffer.from(html, 'utf8'));

  addAttachment(cfb, '', 0, {
    method: 1,
    fileName: 'logo.png',
    fileNameShort: 'LOGO.PNG',
    displayName: 'logo.png',
    mimeTag: 'image/png',
    contentId: 'logo@example',
    data: makeTinyPng(),
  });
  addAttachment(cfb, '', 1, {
    method: 1,
    fileName: 'notes.txt',
    fileNameShort: 'NOTES.TXT',
    displayName: 'notes.txt',
    mimeTag: 'text/plain',
    data: Buffer.from('Q4 notes\r\n- Revenue steady\r\n- Costs flat\r\n', 'utf8'),
  });

  addRecipient(cfb, '', 0, { name: 'Kasun Silva', email: 'kasun@example.com', type: 1 });
  addRecipient(cfb, '', 1, { name: 'Amaya Fernando', email: 'amaya@example.org', type: 2 });

  addStream(
    cfb,
    '__properties_version1.0',
    topLevelPropertiesStream(
      [filetimeEntry(0x0e06, date), filetimeEntry(0x0039, date)],
      2,
      2
    )
  );
  return saveCfb(cfb, 'html-inline.msg');
}

// --- 3. rtf-only.msg ---
function buildRtfHtml() {
  // HTML encapsulated in RTF per [MS-OXRTFEX].
  return [
    '{\\rtf1\\ansi\\ansicpg1252\\deff0\\fromhtml1',
    '{\\fonttbl{\\f0\\fswiss\\fcharset0 Arial;}}',
    '{\\colortbl;\\red0\\green0\\blue0;}',
    '{\\*\\htmltag0 <html>}',
    '{\\*\\htmltag2 <head>}',
    '{\\*\\htmltag64 <meta http-equiv="Content-Type" content="text/html; charset=utf-8">}',
    '{\\*\\htmltag1 </head>}',
    '{\\*\\htmltag3 <body>}',
    '{\\*\\htmltag64 <h1>Quarterly update</h1>}',
    '{\\*\\htmltag64 <p>Progress is <b>on track</b>. Read <a href="https://example.org">the plan</a> for details.</p>}',
    '{\\*\\htmltag4 </body>}',
    '{\\*\\htmltag5 </html>}',
    '\\par}',
  ].join('\r\n');
}

function makeCompressedRtf(rtfBytes) {
  // [MS-OXRTFCP] uncompressed form: 16-byte header with COMPTYPE = MELA.
  const header = Buffer.alloc(16);
  header.writeUInt32LE(rtfBytes.length + 12, 0); // COMPSIZE = contents + 12
  header.writeUInt32LE(rtfBytes.length, 4); // RAWSIZE
  header.writeUInt32LE(0x414c454d, 8); // "MELA" = UNCOMPRESSED
  header.writeUInt32LE(0, 12); // CRC (must be 0 for uncompressed)
  return Buffer.concat([header, rtfBytes]);
}

function makeRtfOnly() {
  const cfb = CFB.utils.cfb_new();
  addNameId(cfb);

  const subject = 'Q4 update (RTF only)';
  const sender = 'Nimal Perera';
  const senderEmail = 'nimal@example.com';
  const date = '2026-12-19T14:15:00Z';

  setCommonMessageProps(cfb, '', {
    subject,
    senderName: sender,
    senderEmail,
    displayTo: 'Kasun Silva',
    displayCc: 'Amaya Fernando',
  });
  const rtf = Buffer.from(buildRtfHtml(), 'utf8');
  addBinaryProp(cfb, '', '1009', makeCompressedRtf(rtf));

  addRecipient(cfb, '', 0, { name: 'Kasun Silva', email: 'kasun@example.com', type: 1 });
  addRecipient(cfb, '', 1, { name: 'Amaya Fernando', email: 'amaya@example.org', type: 2 });

  addStream(
    cfb,
    '__properties_version1.0',
    topLevelPropertiesStream(
      [filetimeEntry(0x0e06, date), filetimeEntry(0x0039, date)],
      2,
      0
    )
  );
  return saveCfb(cfb, 'rtf-only.msg');
}

// --- 4. embedded.msg ---
function makeEmbedded() {
  const cfb = CFB.utils.cfb_new();
  addNameId(cfb);

  const outerDate = '2026-12-20T08:00:00Z';
  const innerDate = '2026-12-15T11:00:00Z';

  setCommonMessageProps(cfb, '', {
    subject: 'FW: Meeting notes',
    senderName: 'Nimal Perera',
    senderEmail: 'nimal@example.com',
    displayTo: 'Amaya Fernando',
  });
  addUnicodeProp(cfb, '', '1000', 'Forwarding the meeting notes for your review.\r\n');

  addRecipient(cfb, '', 0, { name: 'Amaya Fernando', email: 'amaya@example.org', type: 1 });

  const attachStorage = addAttachment(cfb, '', 0, {
    method: 5, // embedded message
    fileName: 'Forwarded: Meeting notes',
    fileNameShort: 'FORWARD~1.MSG',
    displayName: 'Forwarded: Meeting notes',
  });

  // Embedded message lives in __substg1.0_3701000D with its own 24-byte
  // properties header, recipients and plain body.
  const innerBase = `${attachStorage}/__substg1.0_3701000D/`;
  setCommonMessageProps(cfb, innerBase, {
    subject: 'Meeting notes',
    senderName: 'Kasun Silva',
    senderEmail: 'kasun@example.com',
    displayTo: 'Amaya Fernando',
  });
  addUnicodeProp(
    cfb,
    innerBase,
    '1000',
    'Agenda:\r\n\r\n1. Review Q4 numbers.\r\n2. Plan the January release.'
  );
  addRecipient(cfb, innerBase, 0, {
    name: 'Amaya Fernando',
    email: 'amaya@example.org',
    type: 1,
  });
  addStream(
    cfb,
    `${innerBase}__properties_version1.0`,
    embeddedPropertiesStream(
      [filetimeEntry(0x0e06, innerDate), filetimeEntry(0x0039, innerDate)],
      1,
      0
    )
  );

  addStream(
    cfb,
    '__properties_version1.0',
    topLevelPropertiesStream(
      [filetimeEntry(0x0e06, outerDate), filetimeEntry(0x0039, outerDate)],
      1,
      1
    )
  );
  return saveCfb(cfb, 'embedded.msg');
}

fs.mkdirSync(outDir, { recursive: true });
const results = [makePlain(), makeHtmlInline(), makeRtfOnly(), makeEmbedded()];
for (const r of results) {
  console.log(`wrote test/fixtures/${r.fileName} (${r.bytes} bytes)`);
}
