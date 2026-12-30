import type { Table } from 'dexie';
import { db } from './db';

/**
 * Copies starter data from a JSON file into a table. Safe to run on every launch:
 *  - new in the file          -> added
 *  - already there, untouched -> refreshed, so fixes in the file reach the phone
 *  - edited in the app        -> left alone, your version wins
 * Removing an entry from the file does NOT remove it from the database.
 */
export async function seedTable<T extends { id: string; edited: boolean; archived: boolean }>(
  table: Table<T, string>,
  seed: Omit<T, 'edited' | 'archived'>[],
): Promise<void> {
  // A transaction is all-or-nothing: if it fails halfway, nothing is saved.
  await db.transaction('rw', table, async () => {
    const existing = await table.bulkGet(seed.map((item) => (item as { id: string }).id));
    const toWrite = seed
      .filter((_, i) => !existing[i]?.edited)
      .map((item) => ({ ...item, edited: false, archived: false }) as unknown as T);
    await table.bulkPut(toWrite); // put = insert, or replace if the id exists
  });
}
