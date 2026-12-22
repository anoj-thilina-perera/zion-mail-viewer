import * as vscode from 'vscode';
import { safeFilename } from './filenames';
import type { MailAttachment } from './model';

const DAY = 24 * 60 * 60 * 1000;

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/** "report.pdf", then "report (1).pdf", "report (2).pdf"… for the first name not yet taken. */
async function freeName(folder: vscode.Uri, name: string): Promise<vscode.Uri> {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = vscode.Uri.joinPath(folder, name);
  for (let i = 1; await exists(candidate); i++) {
    candidate = vscode.Uri.joinPath(folder, `${stem} (${i})${extension}`);
  }
  return candidate;
}

export class AttachmentStore {
  private readonly root: vscode.Uri;

  constructor(context: vscode.ExtensionContext) {
    this.root = vscode.Uri.joinPath(context.globalStorageUri, 'attachments');
  }

  /** Removes copies made more than a day ago; other windows may still be showing newer ones. */
  async cleanUp(): Promise<void> {
    try {
      const now = Date.now();
      for (const [name] of await vscode.workspace.fs.readDirectory(this.root)) {
        const folder = vscode.Uri.joinPath(this.root, name);
        const stat = await vscode.workspace.fs.stat(folder);
        if (now - stat.mtime > DAY) {
          await vscode.workspace.fs.delete(folder, { recursive: true, useTrash: false });
        }
      }
    } catch {
      // Nothing stored yet.
    }
  }

  /** Opens a copy of the attachment in VS Code (emails open in this viewer again). */
  async open(attachment: MailAttachment): Promise<void> {
    const folder = vscode.Uri.joinPath(this.root, `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    await vscode.workspace.fs.createDirectory(folder);
    const file = vscode.Uri.joinPath(folder, safeFilename(attachment.filename));
    await vscode.workspace.fs.writeFile(file, attachment.content);
    await vscode.commands.executeCommand('vscode.open', file, { preview: false });
  }

  async save(attachment: MailAttachment, emailUri: vscode.Uri): Promise<void> {
    const name = safeFilename(attachment.filename);
    const target = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.joinPath(emailUri, '..', name),
      saveLabel: 'Save attachment',
      title: `Save ${name}`,
    });
    if (target) {
      await vscode.workspace.fs.writeFile(target, attachment.content);
      void vscode.window.showInformationMessage(`Saved ${target.path.split('/').pop()}.`);
    }
  }

  async saveAll(attachments: MailAttachment[], emailUri: vscode.Uri): Promise<void> {
    const picked = await vscode.window.showOpenDialog({
      defaultUri: vscode.Uri.joinPath(emailUri, '..'),
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Save here',
      title: `Save ${attachments.length} attachments`,
    });
    const folder = picked?.[0];
    if (!folder) {
      return;
    }
    for (const attachment of attachments) {
      // Never overwrite: two attachments, or an existing file, may have the same name.
      const target = await freeName(folder, safeFilename(attachment.filename));
      await vscode.workspace.fs.writeFile(target, attachment.content);
    }
    void vscode.window.showInformationMessage(`Saved ${attachments.length} attachments to ${folder.path.split('/').pop()}.`);
  }
}
