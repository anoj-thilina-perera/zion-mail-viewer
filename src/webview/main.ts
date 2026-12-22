import DOMPurify from 'dompurify';
import type { MailAddress } from '../model';
import type { FromViewer, ToViewer, ViewAttachment, ViewMessage } from '../protocol';
import './viewer.css';

declare function acquireVsCodeApi(): { postMessage(message: FromViewer): void };

const vscode = acquireVsCodeApi();
const app = document.getElementById('app') as HTMLElement;
const send = (message: FromViewer) => vscode.postMessage(message);

// ---------- Small DOM helper (text only, never innerHTML) ----------

type Child = Node | string | null | undefined | false;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string>> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value !== undefined) {
      element.setAttribute(key, value);
    }
  }
  for (const child of children) {
    if (child) {
      element.append(child);
    }
  }
  return element;
}

// ---------- Formatting ----------

function formatDate(iso: string | undefined): string {
  if (!iso) {
    return '';
  }
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

function initials(address: MailAddress | undefined): string {
  const source = address?.name || address?.address.split('@')[0] || '?';
  const words = source.split(/[\s._-]+/).filter((w) => /\p{L}|\p{N}/u.test(w));
  const first = (word: string) => Array.from(word)[0] ?? '';
  const letters = words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : Array.from(words[0] ?? '?').slice(0, 2).join('');
  return letters.toUpperCase();
}

function addressList(label: string, addresses: MailAddress[]): HTMLElement | null {
  if (addresses.length === 0) {
    return null;
  }
  const list = h('span', { class: 'address-list' });
  addresses.forEach((a, i) => {
    const title = a.name && a.address ? `${a.name} <${a.address}>` : undefined;
    list.append(h('span', { class: 'address', title }, a.name || a.address), i < addresses.length - 1 ? ', ' : '');
  });
  return h('div', { class: 'address-row' }, h('span', { class: 'label' }, label), list);
}

// ---------- Email HTML ----------

const REMOTE = /^\s*(https?:)?\/\//i;

/** Removes everything that could run code, submit data or load content without asking. */
function cleanHtml(html: string, allowRemote: boolean): { html: string; blockedImages: number } {
  let blockedImages = 0;
  DOMPurify.removeAllHooks();
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    const element = node as Element;
    if (element.tagName === 'A') {
      const href = element.getAttribute('href');
      if (href) {
        // Show where a link really goes when you point at it.
        element.setAttribute('title', href);
      }
      element.removeAttribute('target');
    }
    if (!allowRemote) {
      for (const attribute of ['src', 'srcset', 'background', 'poster']) {
        const value = element.getAttribute(attribute);
        if (value && (REMOTE.test(value) || (attribute === 'srcset' && /https?:/i.test(value)))) {
          element.removeAttribute(attribute);
          element.setAttribute('data-blocked', '');
          blockedImages++;
        }
      }
      // Background pictures in styles are stopped by the page's security policy; count them for the banner.
      const style = element.getAttribute('style');
      if (style && /url\(\s*['"]?\s*(https?:)?\/\//i.test(style)) {
        blockedImages++;
      }
    }
  });
  const clean = DOMPurify.sanitize(html, {
    WHOLE_DOCUMENT: true,
    FORBID_TAGS: ['form', 'input', 'button', 'select', 'textarea', 'iframe', 'frame', 'frameset', 'object', 'embed', 'base', 'link', 'meta', 'audio', 'video', 'source'],
    FORBID_ATTR: ['action', 'formaction', 'ping'],
    ADD_ATTR: ['data-blocked'],
  });
  DOMPurify.removeAllHooks();
  return { html: clean, blockedImages };
}

const FRAME_STYLE = `<style>
  html { color-scheme: light; }
  body { margin: 0; padding: 20px 24px; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.45; color: #1f1f1f; background: #fff; overflow-wrap: anywhere; }
  img { max-width: 100%; height: auto; }
  img[data-blocked] { display: inline-block; min-width: 16px; min-height: 16px; background: #f1f1f1; outline: 1px dashed #c8c8c8; }
  a { color: #0b62c4; }
  pre { white-space: pre-wrap; }
</style>`;

function renderHtmlBody(html: string, allowRemote: boolean): { element: HTMLElement; blockedImages: number } {
  const { html: clean, blockedImages } = cleanHtml(html, allowRemote);
  // No allow-scripts: nothing in the email can run. allow-same-origin lets this page size the frame and catch link clicks.
  const frame = h('iframe', { class: 'mail-html', sandbox: 'allow-same-origin', title: 'Email message' });
  frame.srcdoc = clean.replace(/<head>/i, `<head>${FRAME_STYLE}`);
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) {
      return;
    }
    const fit = () => {
      frame.style.height = '0';
      frame.style.height = `${doc.documentElement.scrollHeight}px`;
    };
    fit();
    new ResizeObserver(fit).observe(doc.body ?? doc.documentElement);
    doc.querySelectorAll('img').forEach((img) => img.addEventListener('load', fit));
    doc.addEventListener('click', (event) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!link) {
        return;
      }
      event.preventDefault();
      const href = link.getAttribute('href') ?? '';
      if (href.startsWith('#')) {
        doc.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView();
      } else {
        send({ type: 'openLink', href });
      }
    });
  });
  return { element: h('div', { class: 'paper' }, frame), blockedImages };
}

function renderTextBody(text: string): HTMLElement {
  const body = h('div', { class: 'mail-text' });
  const pattern = /\b(?:https?:\/\/|mailto:)[^\s<>"]*[^\s<>".,;:!?)\]'"]/gi;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const href = match[0];
    body.append(text.slice(last, match.index));
    const link = h('a', { href, title: href }, href);
    link.addEventListener('click', (event) => {
      event.preventDefault();
      send({ type: 'openLink', href });
    });
    body.append(link);
    last = (match.index ?? 0) + href.length;
  }
  body.append(text.slice(last));
  return body;
}

// ---------- Attachments ----------

function fileKind(attachment: ViewAttachment): string {
  const extension = attachment.filename.split('.').pop()?.toLowerCase() ?? '';
  if (attachment.mimeType === 'message/rfc822' || extension === 'eml' || extension === 'msg') {
    return 'mail';
  }
  if (attachment.mimeType.startsWith('image/')) {
    return 'image';
  }
  if (attachment.mimeType === 'text/calendar' || extension === 'ics') {
    return 'calendar';
  }
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'odt', 'ods', 'odp', 'rtf', 'md'].includes(extension)) {
    return 'document';
  }
  if (['zip', 'rar', '7z', 'gz', 'tar'].includes(extension)) {
    return 'archive';
  }
  return 'file';
}

const ICONS: Record<string, string> = { mail: '✉', image: '▣', calendar: '▦', document: '▤', archive: '▥', file: '▢' };

function renderAttachments(attachments: ViewAttachment[]): HTMLElement | null {
  const listed = attachments.filter((a) => !a.inline);
  if (listed.length === 0) {
    return null;
  }
  const items = listed.map((attachment) => {
    const kind = fileKind(attachment);
    const open = h('button', { class: 'chip-main', title: `Open ${attachment.filename}` },
      h('span', { class: `file-icon ${kind}`, 'aria-hidden': 'true' }, ICONS[kind]),
      h('span', { class: 'chip-text' }, h('span', { class: 'chip-name' }, attachment.filename), h('span', { class: 'chip-size' }, formatSize(attachment.size))),
    );
    open.addEventListener('click', () => send({ type: 'openAttachment', index: attachment.index }));
    const save = h('button', { class: 'chip-save', title: `Save ${attachment.filename}…`, 'aria-label': `Save ${attachment.filename}` }, '⤓');
    save.addEventListener('click', () => send({ type: 'saveAttachment', index: attachment.index }));
    return h('li', { class: 'chip' }, open, save);
  });
  const total = listed.reduce((sum, a) => sum + a.size, 0);
  const heading = h('div', { class: 'attachments-heading' },
    h('span', null, `${listed.length} attachment${listed.length === 1 ? '' : 's'} · ${formatSize(total)}`),
  );
  if (listed.length > 1) {
    const saveAll = h('button', { class: 'link-button' }, 'Save all…');
    saveAll.addEventListener('click', () => send({ type: 'saveAllAttachments' }));
    heading.append(saveAll);
  }
  return h('section', { class: 'attachments', 'aria-label': 'Attachments' }, heading, h('ul', null, ...items));
}

// ---------- Page ----------

let bodyMode: 'html' | 'text' = 'html';

function renderHeaders(message: ViewMessage): HTMLElement {
  const table = h('table', null, ...message.headers.map((header) => h('tr', null, h('th', null, header.name), h('td', null, header.value))));
  return h('details', { class: 'all-headers' }, h('summary', null, 'All headers'), table);
}

function show(message: ViewMessage, fileName: string, remoteImages: boolean): void {
  document.title = message.subject || fileName;
  const from = message.from;
  const header = h('header', { class: 'mail-header' },
    h('h1', { class: message.subject ? 'subject' : 'subject empty' }, message.subject || '(no subject)'),
    h('div', { class: 'meta' },
      h('div', { class: 'avatar', 'aria-hidden': 'true' }, initials(from)),
      h('div', { class: 'meta-main' },
        h('div', { class: 'from' },
          h('span', { class: 'from-name' }, from?.name || from?.address || 'Unknown sender'),
          from?.name && from.address ? h('span', { class: 'from-address' }, `<${from.address}>`) : null,
        ),
        message.sender ? addressList('Sent by', [message.sender]) : null,
        addressList('To', message.to),
        addressList('Cc', message.cc),
        addressList('Bcc', message.bcc),
        addressList('Reply to', message.replyTo),
      ),
      message.date ? h('time', { class: 'date', datetime: message.date, title: new Date(message.date).toString() }, formatDate(message.date)) : null,
    ),
    message.headers.length > 0 ? renderHeaders(message) : null,
  );

  const hasHtml = !!message.html?.trim();
  const hasText = !!message.text?.trim();
  if (!hasHtml) {
    bodyMode = 'text';
  } else if (!hasText) {
    bodyMode = 'html';
  }

  const bodyHost = h('div', { class: 'body-host' });
  const banner = h('div', { class: 'banner', role: 'status' });
  banner.hidden = true;
  const renderBody = () => {
    bodyHost.replaceChildren();
    banner.hidden = true;
    if (bodyMode === 'html' && hasHtml) {
      const { element, blockedImages } = renderHtmlBody(message.html!, remoteImages);
      bodyHost.append(element);
      if (blockedImages > 0) {
        const load = h('button', null, 'Load pictures');
        load.addEventListener('click', () => send({ type: 'loadRemoteImages' }));
        banner.replaceChildren(h('span', null, 'Pictures from the internet are blocked to protect your privacy.'), load);
        banner.hidden = false;
      }
    } else if (hasText) {
      bodyHost.append(renderTextBody(message.text!));
    } else {
      bodyHost.append(h('p', { class: 'status' }, 'This email has no message text.'));
    }
  };

  let toggle: HTMLElement | null = null;
  if (hasHtml && hasText) {
    const formatted = h('button', { 'aria-pressed': String(bodyMode === 'html') }, 'Formatted');
    const plain = h('button', { 'aria-pressed': String(bodyMode === 'text') }, 'Plain text');
    const pick = (mode: 'html' | 'text') => {
      bodyMode = mode;
      formatted.setAttribute('aria-pressed', String(mode === 'html'));
      plain.setAttribute('aria-pressed', String(mode === 'text'));
      renderBody();
    };
    formatted.addEventListener('click', () => pick('html'));
    plain.addEventListener('click', () => pick('text'));
    toggle = h('div', { class: 'toggle', role: 'group', 'aria-label': 'Message view' }, formatted, plain);
  }

  renderBody();
  const bar = h('div', { class: 'body-bar' }, banner, toggle);
  app.replaceChildren(header, renderAttachments(message.attachments) ?? '', bar, bodyHost);
}

function showError(fileName: string, error: string): void {
  document.title = fileName;
  app.replaceChildren(h('div', { class: 'error' }, h('h1', null, 'This email could not be opened'), h('p', null, `${fileName}: ${error}`)));
}

window.addEventListener('message', (event: MessageEvent<ToViewer>) => {
  const message = event.data;
  if (message.type === 'show') {
    show(message.message, message.fileName, message.remoteImages);
  } else if (message.type === 'error') {
    showError(message.fileName, message.error);
  }
});

send({ type: 'ready' });
