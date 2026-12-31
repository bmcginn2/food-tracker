// Saving everything to one file, and restoring from it.
import { db } from './db';

const FORMAT = 'food-tracker-backup';
const TABLES = ['foods', 'recipes', 'log', 'goals', 'pantry', 'groceries'] as const;
type TableName = (typeof TABLES)[number];

export interface Backup {
  format: typeof FORMAT;
  version: 1 | 2;
  savedAt: string;
  tables: Record<TableName, Record<string, unknown>[]>;
}

export async function createBackup(): Promise<Backup> {
  return db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    const tables = {} as Backup['tables'];
    for (const name of TABLES) tables[name] = await db.table(name).toArray();
    return { format: FORMAT, version: 2, savedAt: new Date().toISOString(), tables };
  });
}

/** Checks a file before anything is touched. */
export function readBackup(text: string): Backup {
  let data: Backup;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a backup from this app');
  }
  if (data?.format !== FORMAT || (data.version !== 1 && data.version !== 2)) {
    throw new Error('That file is not a backup from this app');
  }
  // Version 1 backups are from before the pantry existed.
  if (data.version === 1 && data.tables) data.tables = { ...data.tables, pantry: [], groceries: [] };
  for (const name of TABLES) {
    const key = db.table(name).schema.primKey.keyPath as string;
    const rows = data.tables?.[name];
    if (!Array.isArray(rows) || rows.some((r) => typeof r?.[key] !== 'string')) {
      throw new Error(`The backup is damaged (${name})`);
    }
  }
  return data;
}

/** Replaces everything. All-or-nothing: if it fails, your current data is untouched. */
export async function restoreBackup(backup: Backup): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const name of TABLES) {
      await db.table(name).clear();
      await db.table(name).bulkAdd(backup.tables[name]);
    }
  });
}
