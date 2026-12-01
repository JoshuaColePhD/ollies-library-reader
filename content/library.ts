import type { LibraryEntry } from './schema';
import { entry as caskOfAmontillado } from './lessons/cask-of-amontillado';

/** Add a lesson folder, then list its entry here to place it on the shelf. */
export const library: readonly LibraryEntry[] = [caskOfAmontillado];
