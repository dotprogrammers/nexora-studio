'use strict';
const http = require('node:http');
const service = '@@ID@@';
const items = [{id: 1, title: 'Review brief', state: 'open'}, {id: 2, title: 'Plan work', state: 'done'}];
const server = http.createServer(async (req, res) => {
  function send(code, value) {
    res.writeHead(code, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
    res.end(JSON.stringify(value));
  }
  const error = (code, reason) => send(code, {error: reason});
  try {
    const path = req.url.split('?')[0];
    if (path === '/estimates') {
      if (req.method !== 'POST') return error(405, 'method_not_allowed');
      if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'text/plain')
        return error(415, 'unsupported_media_type');
      let body = '';
      for await (const chunk of req) {
        if (body.length + chunk.length > 4) return error(400, 'invalid_minutes');
        body += chunk.toString('latin1');
      }
      if (!/^[1-9][0-9]{0,3}$/.test(body) || Number(body) > 1440) return error(400, 'invalid_minutes');
      return send(200, {minutes: Number(body), blocks: Math.ceil(Number(body) / 15)});
    }
    if (req.method !== 'GET') return error(405, 'method_not_allowed');
    if (path === '/health' || path === '/ready') return send(200, {service, status: path === '/health' ? 'ok' : 'ready'});
    if (path === '/work-items') return send(200, {items});
    if (path.startsWith('/work-items/')) {
      const key = path.slice(12);
      if (!/^[1-9][0-9]{0,8}$/.test(key)) return error(400, 'invalid_id');
      const item = items.find(row => row.id === Number(key));
      if (item) return send(200, item);
    }
    return error(404, 'not_found');
  } catch {
    if (!res.headersSent) error(400, 'bad_request');
  }
});
server.requestTimeout = 10000;
server.listen(Number(process.env.PORT || '@@PORT@@'), process.env.HOST === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1');
