// The one message format both readers (.eml and .msg) produce and the viewer shows.

export interface MailAddress {
  name: string;
  address: string;
}

export interface MailAttachment {
  filename: string;
  mimeType: string;
  content: Uint8Array;
  contentId?: string;
  /** True when the message body shows it (an image referenced with cid:), so it is not listed separately. */
  inline: boolean;
}

export interface MailHeader {
  name: string;
  value: string;
}

export interface MailMessage {
  format: 'eml' | 'msg';
  subject: string;
  from?: MailAddress;
  /** Set only when it differs from `from` (for example, sent on behalf of someone). */
  sender?: MailAddress;
  replyTo: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  bcc: MailAddress[];
  /** ISO 8601, or undefined when the message has no readable date. */
  date?: string;
  html?: string;
  text?: string;
  headers: MailHeader[];
  attachments: MailAttachment[];
}

/** Turns any date the readers give us into ISO 8601, or undefined if it isn't a real date. */
export function toIsoDate(value: string | Date | undefined | null): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function sameAddress(a?: MailAddress, b?: MailAddress): boolean {
  return !!a && !!b && a.address.toLowerCase() === b.address.toLowerCase();
}

function normaliseContentId(id: string): string {
  return id.trim().replace(/^<|>$/g, '').toLowerCase();
}

/**
 * Replaces cid: links in the HTML body with data: URLs for the matching attachments,
 * and marks those attachments as inline so they are not listed twice.
 */
export function embedInlineImages(html: string, attachments: MailAttachment[]): string {
  const byId = new Map<string, MailAttachment>();
  for (const attachment of attachments) {
    if (attachment.contentId) {
      byId.set(normaliseContentId(attachment.contentId), attachment);
    }
  }
  if (byId.size === 0) {
    return html;
  }
  const dataUrls = new Map<MailAttachment, string>();
  return html.replace(/\bcid:([^"'\s)>]+)/gi, (match, rawId: string) => {
    let id = rawId;
    try {
      id = decodeURIComponent(rawId);
    } catch {
      // Keep the id as written.
    }
    const attachment = byId.get(normaliseContentId(id));
    if (!attachment) {
      return match;
    }
    attachment.inline = true;
    let url = dataUrls.get(attachment);
    if (!url) {
      url = `data:${attachment.mimeType || 'application/octet-stream'};base64,${toBase64(attachment.content)}`;
      dataUrls.set(attachment, url);
    }
    return url;
  });
}

export function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const extensionsByType: Record<string, string> = {
  'message/rfc822': 'eml',
  'application/vnd.ms-outlook': 'msg',
  'text/plain': 'txt',
  'text/html': 'html',
  'text/calendar': 'ics',
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
};

/** A file name for attachments that arrive without one. */
export function fallbackFilename(mimeType: string, index: number): string {
  const extension = extensionsByType[mimeType.toLowerCase()] ?? 'bin';
  return mimeType.toLowerCase() === 'message/rfc822' ? `attached-message-${index + 1}.eml` : `attachment-${index + 1}.${extension}`;
}
