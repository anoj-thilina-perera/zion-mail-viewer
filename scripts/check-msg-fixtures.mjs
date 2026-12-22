// Parse the generated .msg fixtures with @kenjiuno/msgreader and print what it sees.
// Run with: node scripts/check-msg-fixtures.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MsgReaderImport from '@kenjiuno/msgreader';
import decompressImport from '@kenjiuno/decompressrtf';

const MsgReader = MsgReaderImport.default ?? MsgReaderImport;
const decompressRTF = decompressImport.decompressRTF ?? decompressImport;

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = path.join(rootDir, 'test', 'fixtures');
const files = ['plain.msg', 'html-inline.msg', 'rtf-only.msg', 'embedded.msg'];

function toArrayBuffer(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function show(val) {
  if (val === undefined) return '(absent)';
  if (val === null) return '(null)';
  if (val instanceof Uint8Array) return `<${val.length} bytes>`;
  return JSON.stringify(val);
}

function printRecipients(recipients, indent = '') {
  if (!recipients || recipients.length === 0) {
    console.log(`${indent}recipients: (none)`);
    return;
  }
  recipients.forEach((r, i) => {
    console.log(
      `${indent}recipient[${i}]: name=${show(r.name)} email=${show(r.email)} ` +
        `smtpAddress=${show(r.smtpAddress)} recipType=${show(r.recipType)} ` +
        `addressType=${show(r.addressType)}`
    );
  });
}

function summarizeAttachments(msg, fields, indent = '') {
  if (!fields.attachments || fields.attachments.length === 0) {
    console.log(`${indent}attachments: (none)`);
    return;
  }
  fields.attachments.forEach((att, i) => {
    console.log(
      `${indent}attachment[${i}]: fileName=${show(att.fileName)} ` +
        `fileNameShort=${show(att.fileNameShort)} name=${show(att.name)} ` +
        `contentId=${show(att.pidContentId)} mimeTag=${show(att.attachMimeTag)} ` +
        `size=${show(att.contentLength)} innerMsgContent=${show(att.innerMsgContent)}`
    );
    const got = msg.getAttachment(att);
    console.log(
      `${indent}  getAttachment: fileName=${show(got.fileName)} ` +
        `contentBytes=${got.content ? got.content.length : 0}`
    );
    if (got.content && got.content.length >= 8) {
      const sig = Buffer.from(got.content.slice(0, 8)).toString('hex');
      console.log(`${indent}  content head: ${sig}`);
    }
    if (att.innerMsgContentFields) {
      const inner = att.innerMsgContentFields;
      console.log(`${indent}  inner message: subject=${show(inner.subject)} senderName=${show(inner.senderName)} senderEmail=${show(inner.senderEmail)} body=${show(inner.body)} clientSubmitTime=${show(inner.clientSubmitTime)} messageDeliveryTime=${show(inner.messageDeliveryTime)}`);
      printRecipients(inner.recipients, `${indent}  `);
      summarizeAttachments(msg, inner, `${indent}  `);
    }
  });
}

function printMessage(label, msg, fields) {
  console.log(`\n=== ${label} ===`);
  console.log(`dataType=${show(fields.dataType)} error=${show(fields.error)}`);
  console.log(`messageClass=${show(fields.messageClass)}`);
  console.log(`subject=${show(fields.subject)}`);
  console.log(
    `sender: name=${show(fields.senderName)} email=${show(fields.senderEmail)} ` +
      `smtp=${show(fields.senderSmtpAddress)}`
  );
  console.log(
    `dates: clientSubmitTime=${show(fields.clientSubmitTime)} ` +
      `messageDeliveryTime=${show(fields.messageDeliveryTime)}`
  );
  printRecipients(fields.recipients);
  console.log(
    `bodies: body=${show(fields.body)} bodyHtml=${show(fields.bodyHtml)} ` +
      `html=${show(fields.html)} compressedRtf=${show(fields.compressedRtf)}`
  );
  if (fields.compressedRtf) {
    const rtf = decompressRTF(fields.compressedRtf);
    console.log(
      `decompressed RTF (${rtf.length} bytes):\n${Buffer.from(rtf).toString('utf8')}`
    );
  }
  summarizeAttachments(msg, fields);
}

let failed = false;
for (const file of files) {
  const fullPath = path.join(fixturesDir, file);
  if (!fs.existsSync(fullPath)) {
    console.error(`MISSING: ${fullPath}`);
    failed = true;
    continue;
  }
  try {
    const buf = fs.readFileSync(fullPath);
    const reader = new MsgReader(toArrayBuffer(buf));
    const fields = reader.getFileData();
    printMessage(file, reader, fields);
    if (fields.dataType !== 'msg' || fields.error) {
      console.error(`PARSE ERROR in ${file}: ${show(fields.error)}`);
      failed = true;
    }
  } catch (err) {
    console.error(`FAILED ${file}:`, err);
    failed = true;
  }
}

if (failed) process.exitCode = 1;
