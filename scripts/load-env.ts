import { loadEnvFile } from 'node:process';
import { resolve } from 'node:path';

// Node preserves already-set environment values; local overrides load first.
// No dotenv content or credential values are logged.
export function loadLocalEnv(directory = process.cwd()) {
  for (const file of ['.env.local', '.env']) {
    try { loadEnvFile(resolve(directory, file)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error(`Could not load ${file}.`); }
  }
}
