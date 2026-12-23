import { applicationByteLimit, insertApplicationSql, parseApplication } from '../applications.mjs';

function json(status, payload, headers = {}) {
  return Response.json(payload, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  });
}

async function submit(request, database) {
  if (request.method !== 'POST') {
    return json(405, { error: 'Допускается только отправка заявки.' }, { Allow: 'POST' });
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return json(415, { error: 'Ожидается заявка в формате JSON.' });
  }

  const reader = request.body?.getReader();
  if (!reader) return json(400, { error: 'Не удалось прочитать заявку.' });

  const body = new Uint8Array(applicationByteLimit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > body.byteLength) {
        await reader.cancel();
        return json(413, { error: 'Заявка слишком большая.' });
      }
      body.set(value, length);
      length += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const application = parseApplication(new TextDecoder().decode(body.subarray(0, length)));
  if (application.error) return json(application.status, { error: application.error });

  const result = await database.prepare(insertApplicationSql)
    .bind(application.firstField, application.secondField).run();
  if (!result.success) return json(500, { error: 'Не удалось сохранить заявку. Попробуй позже.' });
  return json(201, { id: result.meta.last_row_id });
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/applications') {
      return json(404, { error: 'Страница не найдена.' });
    }
    try {
      return await submit(request, env.DB);
    } catch (error) {
      console.error('Ошибка сохранения заявки:', error.name);
      return json(500, { error: 'Не удалось сохранить заявку. Попробуй позже.' });
    }
  }
};
