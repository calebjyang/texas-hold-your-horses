import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { randomBytes } from 'node:crypto';
import { createRoom, act, snapshot } from './rooms.mjs';

const demo = process.argv.includes('--dark-horse-demo');
const demoDeal = demo ? (await import('../src/utils/photoFinishDemo.ts')).upsetDeal : undefined;
const rooms = new Map();
const port = Number(process.env.PORT || (demo ? 3003 : 3000));
const addresses = Object.values(networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal);
const localURL = addresses.length && 'http://' + addresses[0].address + ':' + port;
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const server = http.createServer(async (req, res) => {
  const json = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'POST' && req.headers['content-type'] !== 'application/json') return json(415, {});
      const [, , group, code, action] = url.pathname.split('/');
      if (group !== 'rooms') return json(404, {});
      if (req.method === 'POST' && !code) {
        let id;
        do { id = randomBytes(3).toString('hex').toUpperCase(); } while (rooms.has(id));
        const room = createRoom();
        rooms.set(id, room);
        return json(201, { code: id, token: room.host, localURL });
      }
      const room = rooms.get(code);
      if (!room) return json(404, { error: 'Room not found.' });
      const credential = req.headers.authorization?.replace(/^Bearer /, '');
      if (req.method === 'GET') return json(200, snapshot(room, credential));
      if (req.method !== 'POST') return json(405, {});
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) return json(413, {});
      }
      return json(200, act(room, action, JSON.parse(body), credential, Date.now(), demo ? () => demoDeal : undefined));
    }
    if (url.pathname === '/' && !url.search) {
      res.writeHead(302, { Location: '/?host' }).end();
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (file !== 'index.html' && !/^assets\/[\w.-]+$/.test(file)) return json(404, {});
    const content = await readFile(new URL('../build/' + file, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] || 'application/octet-stream' });
    res.end(content);
  } catch (error) {
    json(error.code === 'ENOENT' ? 404 : 400, { error: error.message });
  }
});
server.listen(port, '0.0.0.0', () => console.log('Open the host screen at ' + (localURL || 'http://localhost:' + port)));
