import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Every table in the public schema must have row level security switched on. The API reaches the
 * database as its owner (which RLS doesn't stop), but Supabase also serves the public schema straight
 * to anyone holding the app's publishable key: a table without RLS is readable and writable by the
 * whole internet. This reads the migrations, with no database, and fails the moment one adds a table
 * and forgets the switch.
 */
const MIGRATIONS = join(import.meta.dirname, '..', 'prisma', 'migrations');

/** A table name as written in SQL (`"Video"`, `public."Video"`, `"public"."Video"`, `video`), without schema or quotes. */
const NAME = String.raw`(?:(?:"?(\w+)"?)\s*\.\s*)?"?(\w+)"?`;

function sqlOf() {
  return readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS, name, 'migration.sql'), 'utf8').replace(/--[^\n]*/g, '') }));
}

export function tablesWithoutRls(migrations: { name: string; sql: string }[]) {
  const created = new Map<string, string>();
  const secured = new Set<string>();
  for (const { name, sql } of migrations) {
    for (const m of sql.matchAll(new RegExp(String.raw`CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?${NAME}`, 'gi')))
      if ((m[1] ?? 'public').toLowerCase() === 'public') created.set(m[2]!, name);
    for (const m of sql.matchAll(new RegExp(String.raw`DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?${NAME}`, 'gi')))
      if ((m[1] ?? 'public').toLowerCase() === 'public') created.delete(m[2]!);
    for (const m of sql.matchAll(new RegExp(String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${NAME}\s+RENAME\s+TO\s+"?(\w+)"?`, 'gi'))) {
      if (created.has(m[2]!)) {
        created.set(m[3]!, created.get(m[2]!)!);
        created.delete(m[2]!);
      }
      // Row level security stays on a table when it is renamed.
      if (secured.delete(m[2]!)) secured.add(m[3]!);
    }
    for (const m of sql.matchAll(new RegExp(String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${NAME}\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY`, 'gi')))
      if ((m[1] ?? 'public').toLowerCase() === 'public') secured.add(m[2]!);
    for (const m of sql.matchAll(new RegExp(String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${NAME}\s+DISABLE\s+ROW\s+LEVEL\s+SECURITY`, 'gi')))
      secured.delete(m[2]!);
  }
  return [...created].filter(([table]) => !secured.has(table)).map(([table, migration]) => `${table} (created in ${migration})`);
}

describe('row level security', () => {
  it('is switched on for every table the migrations create in the public schema', () => {
    const migrations = sqlOf();
    expect(migrations.length).toBeGreaterThan(10);
    expect(tablesWithoutRls(migrations)).toEqual([]);
  });

  it('notices a table created without it', () => {
    const ok = { name: '1_ok', sql: 'CREATE TABLE "A" ("id" TEXT);\nALTER TABLE "A" ENABLE ROW LEVEL SECURITY;' };
    expect(tablesWithoutRls([ok])).toEqual([]);
    expect(tablesWithoutRls([ok, { name: '2_bad', sql: 'CREATE TABLE "public"."B" ("id" TEXT);' }])).toEqual(['B (created in 2_bad)']);
    // Enabled in a later migration counts; another schema's tables aren't checked; a dropped table isn't either.
    expect(
      tablesWithoutRls([
        { name: '1', sql: 'CREATE TABLE "B" ("id" TEXT); CREATE TABLE "private"."C" ("id" TEXT); CREATE TABLE IF NOT EXISTS "D" ("id" TEXT);' },
        { name: '2', sql: 'ALTER TABLE public."B" ENABLE ROW LEVEL SECURITY; DROP TABLE "D";' },
      ]),
    ).toEqual([]);
    // Switching it off again is caught too.
    expect(tablesWithoutRls([ok, { name: '3', sql: 'ALTER TABLE "A" DISABLE ROW LEVEL SECURITY;' }])).toEqual(['A (created in 1_ok)']);
  });
});
