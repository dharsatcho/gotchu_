import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = fileURLToPath(new URL('.', import.meta.url));
const dataDirectory = resolve(root, process.env.DATA_DIR || '.data');
await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
const database = new DatabaseSync(resolve(dataDirectory, 'applications.sqlite'));
database.exec(`
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY,
    first_field TEXT NOT NULL,
    second_field TEXT NOT NULL,
    consent INTEGER NOT NULL CHECK (consent = 1),
    submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ) STRICT;
`);
const saveApplication = database.prepare(
  'INSERT INTO applications (first_field, second_field, consent) VALUES (?, ?, 1)'
);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2'
};

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(payload));
}

async function submitApplication(request, response) {
  const contentType = request.headers['content-type']?.split(';')[0].trim();
  if (contentType !== 'application/json') {
    return sendJson(response, 415, { error: 'Ожидается заявка в формате JSON.' });
  }

  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 4096) {
      request.resume();
      return sendJson(response, 413, { error: 'Заявка слишком большая.' });
    }
    chunks.push(chunk);
  }

  let application;
  try {
    application = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return sendJson(response, 400, { error: 'Не удалось прочитать заявку.' });
  }

  const firstField = typeof application?.firstField === 'string' ? application.firstField.trim() : '';
  const secondField = typeof application?.secondField === 'string' ? application.secondField.trim() : '';
  if (!firstField || !secondField || firstField.length > 254 || secondField.length > 254) {
    return sendJson(response, 422, { error: 'Заполни оба поля. В каждом должно быть до 254 символов.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondField)) {
    return sendJson(response, 422, { error: 'Проверь адрес электронной почты.' });
  }
  if (application.consent !== true) {
    return sendJson(response, 422, { error: 'Подтверди согласие на обработку данных.' });
  }

  const result = saveApplication.run(firstField, secondField);
  sendJson(response, 201, { id: Number(result.lastInsertRowid) });
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/api/applications') {
      if (request.method === 'POST') return await submitApplication(request, response);
      response.setHeader('Allow', 'POST');
      return sendJson(response, 405, { error: 'Допускается только отправка заявки.' });
    }

    if (!['GET', 'HEAD'].includes(request.method)) {
      response.setHeader('Allow', 'GET, HEAD');
      return sendJson(response, 405, { error: 'Метод недоступен.' });
    }

    const publicPath = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
    const filename = resolve(root, '.' + publicPath);
    const assetsRoot = resolve(root, 'assets') + sep;
    const contentType = mimeTypes[extname(filename)];
    const isPublic = ['/index.html', '/style.css', '/app.js'].includes(publicPath)
      || (filename.startsWith(assetsRoot) && !filename.startsWith(dataDirectory + sep));
    if (!isPublic || !contentType) return sendJson(response, 404, { error: 'Страница не найдена.' });

    const content = await readFile(filename);
    response.writeHead(200, { 'Content-Type': contentType, 'Content-Length': content.length });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') {
      return sendJson(response, 404, { error: 'Страница не найдена.' });
    }
    if (error instanceof URIError) {
      return sendJson(response, 400, { error: 'Некорректный адрес.' });
    }
    console.error('Ошибка обработки запроса:', error.code || error.name);
    sendJson(response, 500, { error: 'Не удалось обработать запрос. Попробуй позже.' });
  }
});

server.listen(Number(process.env.PORT ?? 3000), process.env.HOST || '127.0.0.1', () => {
  const { address, port } = server.address();
  console.log(`Gotchu: http://${address}:${port}`);
});
