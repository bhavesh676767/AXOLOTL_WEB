import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('tracked production environment contains browser-public values only', async () => {
  const source = await readFile(new URL('../.env.production', import.meta.url), 'utf8');
  const values = new Map();
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const separator = line.indexOf('=');
    assert.ok(separator > 0, 'Invalid production environment entry');
    const name = line.slice(0, separator).trim();
    assert.ok(['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'].includes(name), 'Only allowlisted public settings may be committed');
    values.set(name, line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, ''));
  }
  assert.equal(values.size, 2, 'Both public settings are required');
  assert.ok(/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(values.get('VITE_SUPABASE_URL')), 'Expected a public Supabase URL');
  assert.ok(/^sb_publishable_[A-Za-z0-9_-]+$/.test(values.get('VITE_SUPABASE_PUBLISHABLE_KEY')), 'Expected a Supabase publishable key');
});
