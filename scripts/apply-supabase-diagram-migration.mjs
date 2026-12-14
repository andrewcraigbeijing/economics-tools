import { readFile } from 'node:fs/promises';

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is required.');

const query = await readFile(new URL('../supabase/migrations/202612100001_diagram_usage.sql', import.meta.url), 'utf8');
let response;
try {
  response = await fetch('https://api.supabase.com/v1/projects/fvylqvrcgtqoqdyenjce/database/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(30000)
  });
} catch (error) {
  console.error(`::error title=Diagram quota migration::Request failed: ${error.name}`);
  process.exit(1);
}
if (!response.ok) {
  console.error(`::error title=Diagram quota migration::Management API returned HTTP ${response.status}`);
  process.exit(1);
}
console.log('Diagram quota migration applied.');
