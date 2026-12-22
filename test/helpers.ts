import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Tests are bundled into dist/test, so fixtures are found from the repo root.
export function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join(process.cwd(), 'test', 'fixtures', name)));
}
