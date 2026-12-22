import * as vscode from 'vscode';
import { AttachmentStore } from './attachments';
import { MailEditorProvider } from './mailEditorProvider';

export function activate(context: vscode.ExtensionContext): void {
  const store = new AttachmentStore(context);
  void store.cleanUp();
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(MailEditorProvider.viewType, new MailEditorProvider(context, store), {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: true,
    }),
  );
}

export function deactivate(): void {}
