import { readFile } from 'node:fs/promises';

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is required.');

const query = await readFile(new URL('../supabase/migrations/202612100001_diagram_usage.sql', import.meta.url), 'utf8');
const response = await fetch('https://api.supabase.com/v1/projects/fvylqvrcgtqoqdyenjce/database/query', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query }),
  signal: AbortSignal.timeout(30000)
});
if (!response.ok) {
  const detail = (await response.text()).slice(0, 500);
  throw new Error(`Diagram quota migration failed (HTTP ${response.status}): ${detail}`);
}
console.log('Diagram quota migration applied.');
