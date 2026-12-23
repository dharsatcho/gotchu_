export const applicationByteLimit = 4096;
export const insertApplicationSql =
  'INSERT INTO applications (first_field, second_field, consent) VALUES (?, ?, 1)';

export function parseApplication(body) {
  let application;
  try {
    application = JSON.parse(body);
  } catch {
    return { status: 400, error: 'Не удалось прочитать заявку.' };
  }

  const firstField = typeof application?.firstField === 'string' ? application.firstField.trim() : '';
  const secondField = typeof application?.secondField === 'string' ? application.secondField.trim() : '';
  if (!firstField || !secondField || firstField.length > 254 || secondField.length > 254) {
    return { status: 422, error: 'Заполни оба поля. В каждом должно быть до 254 символов.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondField)) {
    return { status: 422, error: 'Проверь адрес электронной почты.' };
  }
  if (application.consent !== true) {
    return { status: 422, error: 'Подтверди согласие на обработку данных.' };
  }
  return { firstField, secondField };
}
