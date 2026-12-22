import type { MailMessage } from '../model';

/** Reads an Outlook .msg email. */
export async function parseMsg(_bytes: Uint8Array): Promise<MailMessage> {
  throw new Error('Outlook .msg files are not supported yet.');
}
