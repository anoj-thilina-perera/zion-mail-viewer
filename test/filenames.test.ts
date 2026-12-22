import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeFilename } from '../src/filenames';

test('attachment names cannot leave the folder or use reserved names', () => {
  assert.equal(safeFilename('report.pdf'), 'report.pdf');
  assert.equal(safeFilename('../../etc/passwd'), '_.._etc_passwd');
  assert.equal(safeFilename('C:\\Windows\\evil.bat'), 'C_Windows_evil.bat');
  assert.equal(safeFilename('  .hidden.  '), 'hidden');
  assert.equal(safeFilename('con.txt'), '_con.txt');
  assert.equal(safeFilename('a\u0000b\nc.txt'), 'a_b_c.txt');
  assert.equal(safeFilename('...'), 'attachment');
  assert.equal(safeFilename('x'.repeat(300) + '.pdf').length, 180);
});
