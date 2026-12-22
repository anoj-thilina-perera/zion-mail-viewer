// Messages passed between the extension and the viewer webview.
import type { MailAddress, MailHeader } from './model';

export interface ViewAttachment {
  index: number;
  filename: string;
  mimeType: string;
  size: number;
  inline: boolean;
}

export interface ViewMessage {
  format: 'eml' | 'msg';
  subject: string;
  from?: MailAddress;
  sender?: MailAddress;
  replyTo: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  bcc: MailAddress[];
  date?: string;
  html?: string;
  text?: string;
  headers: MailHeader[];
  attachments: ViewAttachment[];
}

export type ToViewer =
  | { type: 'show'; message: ViewMessage; fileName: string; remoteImages: boolean }
  | { type: 'error'; fileName: string; error: string };

export type FromViewer =
  | { type: 'ready' }
  | { type: 'loadRemoteImages' }
  | { type: 'openLink'; href: string }
  | { type: 'openAttachment'; index: number }
  | { type: 'saveAttachment'; index: number }
  | { type: 'saveAllAttachments' };
