const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const TTL_MS = 15 * 60 * 1000;
const CODE_LENGTH = 4;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_REQUEST_BYTES = 15 * 1024 * 1024;

const store = new Map();

function makeCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length));
  }
  return code;
}

function cleanupExpired() {
  const now = Date.now();
  for (const [code, item] of store.entries()) {
    if (item.expiresAt <= now) {
      store.delete(code);
    }
  }
}

function generateUniqueCode() {
  for (let tries = 0; tries < 20; tries += 1) {
    const code = makeCode();
    if (!store.has(code)) return code;
  }
  throw new Error('Unable to generate unique code');
}

function serveFile(res, filePath, contentType) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server error');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

function jsonResponse(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  });
  res.end(body);
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.on('data', (chunk) => { body += chunk.toString(); });
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        reject(new Error('Request body is too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  cleanupExpired();

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/') {
    serveFile(res, path.join(__dirname, 'index.html'), 'text/html; charset=utf-8');
    return;
  }

  if (req.method === 'GET' && pathname === '/api/paste') {
    const code = String(url.searchParams.get('code') || '').toUpperCase();
    if (!/^[A-Z2-9]{4}$/.test(code)) {
      jsonResponse(res, 400, { error: 'Invalid code.' });
      return;
    }

    const item = store.get(code);
    if (!item || item.expiresAt <= Date.now()) {
      store.delete(code);
      jsonResponse(res, 404, { error: 'Code not found or expired.' });
      return;
    }

    if (item.burn) {
      store.delete(code);
    }

    if (item.kind === 'file') {
      jsonResponse(res, 200, {
        kind: 'file',
        name: item.name,
        mime: item.mime,
        data: item.data,
      });
    } else {
      jsonResponse(res, 200, { kind: 'text', text: item.text });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/paste') {
    try {
      const body = await parseJsonBody(req);
      const burn = Boolean(body.burn);
      let item;

      if (body.kind === 'file') {
        const name = String(body.name || '').trim().slice(0, 160);
        const mime = String(body.mime || '').toLowerCase();
        const data = String(body.data || '');
        const match = data.match(/^data:(image\/[\w.+-]+|video\/[\w.+-]+);base64,([a-z0-9+/=]+)$/i);
        if (!name || !mime || !match || match[1].toLowerCase() !== mime) {
          jsonResponse(res, 400, { error: 'A valid image or video file is required.' });
          return;
        }
        const bytes = Buffer.from(match[2], 'base64').length;
        if (bytes > MAX_FILE_BYTES) {
          jsonResponse(res, 413, { error: 'Files must be 10 MB or smaller.' });
          return;
        }
        item = { kind: 'file', name, mime, data, burn };
      } else {
        const text = String(body.text || '').trim();
        if (!text) {
          jsonResponse(res, 400, { error: 'Paste text is required.' });
          return;
        }
        item = { kind: 'text', text, burn };
      }
      const code = generateUniqueCode();
      store.set(code, {
        ...item,
        expiresAt: Date.now() + TTL_MS,
      });
      jsonResponse(res, 200, { code, ttlMinutes: 15 });
    } catch (err) {
      jsonResponse(res, 400, { error: 'Invalid request body.' });
    }
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/')) {
    const staticMap = {
      '/qrcode.min.js': path.join(__dirname, 'qrcode.min.js'),
      '/favicon.ico': path.join(__dirname, 'favicon.ico'),
    };
    if (staticMap[pathname]) {
      serveFile(res, staticMap[pathname], 'application/javascript');
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
