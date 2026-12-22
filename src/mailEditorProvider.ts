import * as vscode from 'vscode';
import { AttachmentStore } from './attachments';
import type { MailMessage } from './model';
import { parseMail } from './parse';
import type { FromViewer, ToViewer, ViewMessage } from './protocol';

const SAFE_LINK = /^(https?|mailto):/i;

export class MailEditorProvider implements vscode.CustomReadonlyEditorProvider {
  static readonly viewType = 'zionMailViewer.mail';

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly store: AttachmentStore,
  ) {}

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose: () => {} };
  }

  resolveCustomEditor(document: vscode.CustomDocument, panel: vscode.WebviewPanel): void {
    new MailView(this.context, this.store, document.uri, panel);
  }
}

/** One open viewer tab. */
class MailView {
  private message: MailMessage | undefined;
  private remoteImages = vscode.workspace.getConfiguration('zionMailViewer').get('remoteImages') === 'allow';
  private readonly dist: vscode.Uri;
  private readonly fileName: string;

  constructor(
    context: vscode.ExtensionContext,
    private readonly store: AttachmentStore,
    private readonly uri: vscode.Uri,
    private readonly panel: vscode.WebviewPanel,
  ) {
    this.dist = vscode.Uri.joinPath(context.extensionUri, 'dist');
    this.fileName = uri.path.split('/').pop() ?? uri.path;
    panel.webview.options = { enableScripts: true, localResourceRoots: [this.dist] };

    const disposables: vscode.Disposable[] = [
      panel.webview.onDidReceiveMessage((message: FromViewer) => this.onMessage(message)),
    ];
    // Show changes made to the file while it is open.
    if (uri.scheme === 'file') {
      const folder = vscode.Uri.joinPath(uri, '..');
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, this.fileName));
      disposables.push(watcher, watcher.onDidChange(() => this.load()), watcher.onDidCreate(() => this.load()));
    }
    panel.onDidDispose(() => disposables.forEach((d) => d.dispose()));
    this.render();
  }

  private render(): void {
    this.panel.webview.html = renderShell(this.panel.webview, this.dist, this.remoteImages);
  }

  private post(message: ToViewer): void {
    void this.panel.webview.postMessage(message);
  }

  private async load(): Promise<void> {
    try {
      const bytes = await vscode.workspace.fs.readFile(this.uri);
      this.message = await parseMail(bytes);
      this.post({ type: 'show', message: toViewMessage(this.message), fileName: this.fileName, remoteImages: this.remoteImages });
    } catch (error) {
      this.message = undefined;
      this.post({ type: 'error', fileName: this.fileName, error: error instanceof Error ? error.message : String(error) });
    }
  }

  private onMessage(message: FromViewer): void {
    switch (message.type) {
      case 'ready':
        void this.load();
        break;
      case 'loadRemoteImages':
        // The page's security policy has to change too, so the page is rebuilt.
        this.remoteImages = true;
        this.render();
        break;
      case 'openLink':
        void openLink(message.href);
        break;
      case 'openAttachment':
      case 'saveAttachment': {
        const attachment = this.message?.attachments[message.index];
        if (attachment) {
          const action = message.type === 'openAttachment' ? this.store.open(attachment) : this.store.save(attachment, this.uri);
          void action.catch((error) => this.reportError(`Could not ${message.type === 'openAttachment' ? 'open' : 'save'} ${attachment.filename}`, error));
        }
        break;
      }
      case 'saveAllAttachments': {
        const listed = this.message?.attachments.filter((a) => !a.inline) ?? [];
        void this.store.saveAll(listed, this.uri).catch((error) => this.reportError('Could not save the attachments', error));
        break;
      }
      default:
        break;
    }
  }

  private reportError(what: string, error: unknown): void {
    void vscode.window.showErrorMessage(`${what}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Shows the full address first, because a link's text in an email can hide where it really goes. */
async function openLink(href: string): Promise<void> {
  if (!SAFE_LINK.test(href)) {
    return;
  }
  const isMail = /^mailto:/i.test(href);
  const open = isMail ? 'Write email' : 'Open link';
  const copy = isMail ? 'Copy address' : 'Copy link';
  const choice = await vscode.window.showInformationMessage(
    isMail ? 'Write an email in your email app?' : 'Open this link in your browser?',
    { modal: true, detail: href },
    open,
    copy,
  );
  if (choice === open) {
    await vscode.env.openExternal(vscode.Uri.parse(href, true));
  } else if (choice === copy) {
    await vscode.env.clipboard.writeText(isMail ? href.replace(/^mailto:/i, '') : href);
  }
}

function toViewMessage(message: MailMessage): ViewMessage {
  return {
    ...message,
    attachments: message.attachments.map((attachment, index) => ({
      index,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      size: attachment.content.byteLength,
      inline: attachment.inline,
    })),
  };
}

function renderShell(webview: vscode.Webview, dist: vscode.Uri, remoteImages: boolean): string {
  const nonce = createNonce();
  const script = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.js'));
  const style = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.css'));
  // Email HTML may only use inline styles and embedded pictures; internet pictures need the user's OK.
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `img-src ${webview.cspSource} data:${remoteImages ? ' https:' : ''}`,
    'font-src data:',
    'frame-src about:',
  ].join('; ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${style}">
</head>
<body>
<main id="app"><p class="status">Opening email…</p></main>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}

function createNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('base64url');
}
