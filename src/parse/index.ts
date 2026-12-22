import type { MailMessage } from '../model';
import { parseEml } from './eml';

const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/** True for Outlook .msg files, which are OLE compound files rather than text. */
export function isOutlookMsg(bytes: Uint8Array): boolean {
  return OLE_SIGNATURE.every((value, i) => bytes[i] === value);
}

/** Reads an email file, going by its contents rather than its file name. */
export async function parseMail(bytes: Uint8Array): Promise<MailMessage> {
  if (isOutlookMsg(bytes)) {
    const { parseMsg } = await import('./msg');
    return parseMsg(bytes);
  }
  return parseEml(bytes);
}
