// Local-only server for Build Ledger on this PC.
// Serves the built app (dist/) and adds two small actions the online version can't do:
//   POST /api/launch  {folder, launch}  - opens a launcher file (e.g. "Start PostKeeper (tray).vbs")
//   POST /api/open    {folder}          - opens a folder in File Explorer
//
// Safety rules (see BUILD_NOTES.md):
// - Listens on 127.0.0.1 only, so nothing on the network can reach it.
// - Only accepts requests from the Build Ledger page itself (Origin and Host checked, plus a
//   custom header that other websites can't send without permission). This stops any other
//   website open in your browser from using it.
// - It never runs a typed command line. It only opens an existing file that is inside the
//   entry's own local folder and is a .vbs, .bat, .cmd, .exe or .lnk file, the same as
//   double-clicking it in File Explorer.

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 5173;
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
const LAUNCH_TYPES = new Set(['.vbs', '.bat', '.cmd', '.exe', '.lnk']);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain' };

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

async function isDir(p) { try { return (await stat(p)).isDirectory(); } catch { return false; } }
async function isFile(p) { try { return (await stat(p)).isFile(); } catch { return false; } }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 10_000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { reject(new Error('bad json')); } });
  });
}

function openWithWindows(target, cwd) {
  // explorer.exe opens a file or folder exactly as a double-click would.
  const child = spawn('explorer.exe', [target], { cwd, detached: true, stdio: 'ignore', windowsHide: false });
  child.on('error', (e) => console.error('Could not open', target, e.message));
  child.unref();
}

async function api(req, res, url) {
  if (url.pathname === '/api/ping' && req.method === 'GET') return send(res, 200, { ok: true, launcher: true });
  if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed' });
  if (!ORIGINS.has(req.headers.origin) || req.headers['x-build-ledger'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
    return send(res, 403, { error: 'Only the Build Ledger page on this PC can do that.' });
  }
  let body;
  try { body = await readBody(req); } catch { return send(res, 400, { error: 'Bad request' }); }
  const folder = typeof body.folder === 'string' ? path.resolve(body.folder) : '';
  if (!folder || !path.isAbsolute(String(body.folder)) || !(await isDir(folder))) return send(res, 400, { error: 'That folder was not found on this PC.' });

  if (url.pathname === '/api/open') {
    openWithWindows(folder, folder);
    return send(res, 200, { ok: true });
  }
  if (url.pathname === '/api/launch') {
    const launch = String(body.launch || '').trim().replace(/^"|"$/g, '');
    const file = path.resolve(folder, launch);
    const inside = file.toLowerCase().startsWith(folder.toLowerCase() + path.sep);
    if (!launch || !inside || !LAUNCH_TYPES.has(path.extname(file).toLowerCase())) {
      return send(res, 400, { error: 'Only a .vbs, .bat, .cmd, .exe or .lnk file inside the project folder can be launched.' });
    }
    if (!(await isFile(file))) return send(res, 404, { error: `"${launch}" was not found in ${folder}.` });
    openWithWindows(file, path.dirname(file));
    console.log(new Date().toISOString(), 'Launched', file);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return send(res, 403, 'Forbidden', 'text/plain');
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Not allowed', 'text/plain');
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) return send(res, 403, 'Forbidden', 'text/plain');
    if (await isDir(file)) file = path.join(file, 'index.html');
    if (!(await isFile(file))) file = path.join(root, 'index.html');
    send(res, 200, await readFile(file), MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  } catch (e) {
    console.error(e);
    send(res, 500, 'Server error', 'text/plain');
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`Build Ledger running at http://localhost:${PORT}/ (launching apps enabled)`));
