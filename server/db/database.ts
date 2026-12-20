import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface OasisDatabase {
  raw: DatabaseSync;
  dbPath: string;
  close(): void;
}

function findSchemaPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'server', 'db', 'schema.sql'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'schema.sql'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not locate server/db/schema.sql');
}

export function openOasisDatabase(dbPath: string): OasisDatabase {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    raw.exec('PRAGMA journal_mode = WAL;');
  }

  const schemaSql = fs.readFileSync(findSchemaPath(), 'utf8');
  raw.exec(schemaSql);

  // Safe additive migration for existing DBs
  try {
    raw.exec('ALTER TABLE auth_accounts ADD COLUMN avatar_url TEXT;');
  } catch {
    // Column already exists
  }

  return {
    raw,
    dbPath,
    close() {
      raw.close();
    },
  };
}
