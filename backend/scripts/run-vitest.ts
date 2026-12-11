// Starts Vitest through a path with an upper-case drive letter.
// On Windows, a shell opened at c:\ (lower case) makes npm load Vitest from c:\..., while Vite resolves the
// test files' `import 'vitest'` to C:\.... Node treats those as two different modules, so the test files get a
// second, uninitialised copy of Vitest and every file fails at collection. Vitest is already loaded when
// vitest.config.ts runs, so the config can't fix it; the entry path has to be right before Vitest starts.
// On Linux and macOS there is no drive letter and the path is used unchanged.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function withUpperCaseDrive(path: string): string {
  return path.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
}

const vitestEntry = withUpperCaseDrive(
  fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)),
);

const result = spawnSync(process.execPath, [vitestEntry, ...process.argv.slice(2)], {
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
