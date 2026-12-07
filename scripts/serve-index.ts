/**
 * Serves dist-index/ on http://localhost:5178 for local test builds (npm run build:local).
 * Sends CORS headers like GitHub Pages does, so the extension can download the list.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';

const PORT = 5178;
const ROOT = join(process.cwd(), 'dist-index');
const TYPES: Record<string, string> = { '.json': 'application/json', '.sig': 'text/plain' };

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(
    /^[\\/]+/,
    '',
  );
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT)) return void res.writeHead(403).end();
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.slice(path.lastIndexOf('.'))] ?? 'application/octet-stream',
    });
    res.end(body);
    console.log(`200 /${path}`);
  } catch {
    res.writeHead(404).end('not found');
    console.log(`404 /${path}`);
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Serving ${ROOT} on http://localhost:${PORT}`));
