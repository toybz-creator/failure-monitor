import { readFile, writeFile } from 'node:fs/promises';
const source = await readFile(new URL('../docs/installation.md', import.meta.url), 'utf8');
for (const file of ['../README.md', '../packages/failure-monitor/README.md']) {
  const path = new URL(file, import.meta.url);
  if (process.argv.includes('--check')) {
    if (await readFile(path, 'utf8') !== source) {
      console.error('Out of sync:', file);
      process.exitCode = 1;
    }
  } else {
    await writeFile(path, source);
  }
}
