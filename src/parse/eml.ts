import PostalMime, { decodeWords, type Address as PostalAddress } from 'postal-mime';
import { embedInlineImages, fallbackFilename, MailAddress, MailAttachment, MailMessage, sameAddress, toIsoDate } from '../model';


function flatten(addresses: PostalAddress[] | PostalAddress | undefined): MailAddress[] {
  if (!addresses) {
    return [];
  }
  const list = Array.isArray(addresses) ? addresses : [addresses];
  const result: MailAddress[] = [];
  for (const entry of list) {
    if (entry.group) {
      result.push(...entry.group.map((member) => ({ name: member.name ?? '', address: member.address ?? '' })));
    } else {
      result.push({ name: entry.name ?? '', address: entry.address ?? '' });
    }
  }
  return result.filter((a) => a.name || a.address);
}

function toBytes(content: ArrayBuffer | Uint8Array | string): Uint8Array {
  if (typeof content === 'string') {
    return new TextEncoder().encode(content);
  }
  return content instanceof Uint8Array ? content : new Uint8Array(content);
}

/** A file name for an attached email, taken from its subject. */
function attachedMailName(content: Uint8Array): string | undefined {
  const head = new TextDecoder('latin1').decode(content.subarray(0, 16384)).split(/\r?\n\r?\n/)[0];
  const match = /^subject:[ \t]*((?:.*)(?:\r?\n[ \t].*)*)/im.exec(head);
  if (!match) {
    return undefined;
  }
  const subject = decodeWords(match[1].replace(/\r?\n[ \t]+/g, ' ')).trim();
  const safe = subject.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return safe ? `${safe}.eml` : undefined;
}

/** Reads an .eml (RFC 822 / MIME) email. */
export async function parseEml(bytes: Uint8Array): Promise<MailMessage> {
  const email = await PostalMime.parse(bytes, {
    attachmentEncoding: 'arraybuffer',
    // Keep forwarded emails as attachments so they can be opened in the viewer.
    forceRfc822Attachments: true,
  });

  const attachments: MailAttachment[] = email.attachments.map((attachment, index) => {
    const content = toBytes(attachment.content);
    const isMail = attachment.mimeType?.toLowerCase() === 'message/rfc822';
    return {
      filename: attachment.filename || (isMail ? attachedMailName(content) : undefined) || fallbackFilename(attachment.mimeType, index),
      mimeType: attachment.mimeType || 'application/octet-stream',
      content,
      contentId: attachment.contentId || undefined,
      inline: false,
    };
  });

  const from = flatten(email.from)[0];
  const sender = flatten(email.sender)[0];

  return {
    format: 'eml',
    subject: email.subject ?? '',
    from,
    sender: sender && !sameAddress(sender, from) ? sender : undefined,
    replyTo: flatten(email.replyTo),
    to: flatten(email.to),
    cc: flatten(email.cc),
    bcc: flatten(email.bcc),
    date: toIsoDate(email.date),
    html: email.html ? embedInlineImages(email.html, attachments) : undefined,
    text: email.text,
    headers: email.headers.map((header) => ({ name: header.originalKey || header.key, value: decodeWords(header.value) })),
    attachments,
  };
}
