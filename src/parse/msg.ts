import MsgReader from '@kenjiuno/msgreader';
import { decompressRTF } from '@kenjiuno/decompressrtf';
import * as iconv from 'iconv-lite';
import { deEncapsulateSync } from 'rtf-stream-parser';
import { embedInlineImages, fallbackFilename, MailAddress, MailAttachment, MailHeader, MailMessage, sameAddress, toIsoDate } from '../model';

/** Windows code page numbers (PR_INTERNET_CPID) to names TextDecoder knows. */
function codepageLabel(codepage: number | undefined): string {
  if (!codepage || codepage === 65001) {
    return 'utf-8';
  }
  if (codepage >= 1250 && codepage <= 1258) {
    return `windows-${codepage}`;
  }
  if (codepage >= 28591 && codepage <= 28606) {
    return `iso-8859-${codepage - 28590}`;
  }
  const named: Record<number, string> = {
    874: 'windows-874',
    932: 'shift_jis',
    936: 'gbk',
    949: 'euc-kr',
    950: 'big5',
    20866: 'koi8-r',
    21866: 'koi8-u',
    50220: 'iso-2022-jp',
    51932: 'euc-jp',
    54936: 'gb18030',
  };
  return named[codepage] ?? 'utf-8';
}

function decodeHtml(bytes: Uint8Array, codepage: number | undefined): string {
  // A charset in the HTML itself wins over the message's code page.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
  const declared = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1];
  for (const label of [declared, codepageLabel(codepage)]) {
    if (!label) {
      continue;
    }
    try {
      return new TextDecoder(label).decode(bytes);
    } catch {
      // Unknown label: try the next one.
    }
  }
  return new TextDecoder().decode(bytes);
}

/** Outlook often stores the HTML body only inside RTF ("encapsulated" HTML). */
function bodyFromRtf(compressed: Uint8Array): { html?: string; text?: string } {
  try {
    const rtf = Buffer.from(decompressRTF(Array.from(compressed)));
    const result = deEncapsulateSync(rtf, {
      mode: 'either',
      decode: (buffer: Buffer, encoding: string) => iconv.decode(buffer, encoding),
    });
    const content = typeof result.text === 'string' ? result.text : result.text.toString('utf8');
    return result.mode === 'html' ? { html: content } : { text: content };
  } catch {
    // Plain RTF without HTML or text inside: the plain-text body is used instead.
    return {};
  }
}

function address(name: string | undefined, ...emails: (string | undefined)[]): MailAddress | undefined {
  // Exchange addresses ("/O=ORG/OU=…") mean nothing to people, so use a real email address.
  const email = emails.find((e) => e && e.includes('@')) ?? '';
  if (!name && !email) {
    return undefined;
  }
  return { name: name ?? '', address: email };
}

function parseHeaders(raw: string | undefined): MailHeader[] {
  if (!raw) {
    return [];
  }
  const headers: MailHeader[] = [];
  for (const line of raw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon > 0) {
      headers.push({ name: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() });
    }
  }
  return headers;
}

const typesByExtension: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  txt: 'text/plain',
  html: 'text/html',
  ics: 'text/calendar',
  eml: 'message/rfc822',
  msg: 'application/vnd.ms-outlook',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function guessType(filename: string): string {
  return typesByExtension[filename.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

/** Reads an Outlook .msg email. */
export async function parseMsg(bytes: Uint8Array): Promise<MailMessage> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const reader = new MsgReader(buffer);
  const data = reader.getFileData();
  if (data.error) {
    throw new Error(data.error);
  }

  const attachments: MailAttachment[] = [];
  (data.attachments ?? []).forEach((attachment, index) => {
    const isMessage = !!attachment.innerMsgContent;
    const file = reader.getAttachment(attachment);
    const filename = file.fileName || attachment.fileName || attachment.name || fallbackFilename(attachment.attachMimeTag ?? '', index);
    attachments.push({
      filename: isMessage && !/\.msg$/i.test(filename) ? `${filename}.msg` : filename,
      mimeType: isMessage ? 'application/vnd.ms-outlook' : attachment.attachMimeTag || guessType(filename),
      content: file.content,
      contentId: attachment.pidContentId || undefined,
      inline: false,
    });
  });

  let html: string | undefined;
  let text = data.body;
  if (data.html && data.html.length > 0) {
    html = decodeHtml(data.html, data.internetCodepage);
  } else if (data.bodyHtml) {
    html = data.bodyHtml;
  } else if (data.compressedRtf) {
    const fromRtf = bodyFromRtf(data.compressedRtf);
    html = fromRtf.html;
    text = text || fromRtf.text;
  }

  const sender = address(data.senderName, data.senderSmtpAddress, data.senderEmail);
  // Someone may send on another person's behalf; then the email is from that other person.
  const onBehalfOf = data.sentRepresentingSmtpAddress ? address(undefined, data.sentRepresentingSmtpAddress) : undefined;
  const from = onBehalfOf && !sameAddress(onBehalfOf, sender) ? onBehalfOf : sender;
  const recipients = (type: 'to' | 'cc' | 'bcc') =>
    (data.recipients ?? [])
      .filter((r) => (r.recipType ?? 'to') === type)
      .map((r) => address(r.name, r.smtpAddress, r.email))
      .filter((a): a is MailAddress => !!a);

  return {
    format: 'msg',
    subject: data.subject ?? '',
    from,
    sender: from !== sender ? sender : undefined,
    replyTo: [],
    to: recipients('to'),
    cc: recipients('cc'),
    bcc: recipients('bcc'),
    date: toIsoDate(data.clientSubmitTime) ?? toIsoDate(data.messageDeliveryTime) ?? toIsoDate(data.creationTime),
    html: html ? embedInlineImages(html, attachments) : undefined,
    text,
    headers: parseHeaders(data.headers),
    attachments,
  };
}
