/** Makes an attachment's name safe to use as a file name on any system. */
export function safeFilename(name: string): string {
  let safe = name
    .replace(/[\\/:*?"<>|\x00-\x1f\x7f]+/g, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 180);
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(safe)) {
    safe = `_${safe}`;
  }
  return safe || 'attachment';
}
