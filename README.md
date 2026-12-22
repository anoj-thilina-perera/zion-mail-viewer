# Zion Mail Viewer

Read email files in VS Code. Open an `.eml` file or an Outlook `.msg` file and see it the way your email app shows it: who sent it, who it went to, when, the formatted message and its attachments.

![An email opened in Zion Mail Viewer, with its sender, recipients, three attachments and the formatted message](images/viewer-light.png)

## What you can do

- **Read emails** saved from Outlook, Thunderbird, Apple Mail, Gmail and most other email apps.
- **See the message as it was sent**: formatting, tables and pictures inside the email. Switch to **Plain text** at any time.
- **Open attachments** in VS Code with one click, or **save** them (one at a time or all at once). Emails attached to emails open in the viewer too.
- **See every detail**: Cc and Bcc, Reply to, "sent on behalf of", and the full list of headers under **All headers**.
- Works in **light and dark themes**. The message itself stays on a white page, as its sender designed it.

## Getting started

1. Install **Zion Mail Viewer** from the Extensions view.
2. Open any `.eml` or `.msg` file. It opens in the viewer straight away.

To see an `.eml` file as raw text instead, right-click its tab or the file and choose **Reopen Editor With… › Text Editor**.

## Privacy and safety

Emails can contain tricks, so the viewer is careful by default:

- **Pictures from the internet are blocked** until you click **Load pictures**. Senders often use them to find out when and where you opened their email. Pictures included in the email itself always show.
- **Nothing in an email can run.** Scripts, forms and embedded pages are removed before the message is shown.
- **Links ask first.** Clicking a link shows its full address, so you can spot a link that pretends to go somewhere else. You can then open it in your browser or copy it.
- **Everything stays on your computer.** The extension does not collect data or send anything anywhere.

![Before a link opens, the viewer shows its full address and asks whether to open it](images/link-check-dark.png)

## Settings

| Setting | What it does |
|---|---|
| `zionMailViewer.remoteImages` | `block` (default): pictures from the internet wait for **Load pictures**. `allow`: always show them. |

## Supported files

| File | Comes from |
|---|---|
| `.eml` | Most email apps: Thunderbird, Apple Mail, Outlook ("Save as"), Gmail ("Download message"), web mail and mail servers |
| `.msg` | Microsoft Outlook on Windows (drag an email out of Outlook, or "Save as") |

## Good to know

- The viewer is for reading. It doesn't send, reply to or change emails.
- Outlook meeting invites and other Outlook items open as messages.
- It runs in desktop VS Code (and editors based on it), not in VS Code for the Web.

## Also from Zion Tech

- [Zion Docs](https://marketplace.visualstudio.com/items?itemName=zion-tech.zion-docs): open Word, Excel, PowerPoint and PDF files in VS Code. Attachments you open from an email use it automatically when it is installed.

## Help and feedback

Found a problem or have an idea? [Open an issue on GitHub](https://github.com/anoj-thilina-perera/zion-mail-viewer/issues). If an email doesn't show correctly, it helps to describe where it came from (which email app). Please don't attach private emails.

## Licence

MIT © 2026 Thilina Perera. Zion Mail Viewer uses open-source packages listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
