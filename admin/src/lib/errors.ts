import { ApiError } from '../api/client';

/** A short Russian line for an error from the API or the network. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return conflictText(error.message);
    }
    if (error.status === 400) {
      return error.details.length > 0
        ? `Проверь поля: ${error.details.join('; ')}`
        : `Проверь поля: ${error.message}`;
    }
    if (error.status === 403) {
      return 'Нет прав: этот аккаунт не админ.';
    }
    if (error.status === 404) {
      return 'Запись не найдена. Возможно, её уже удалили.';
    }
    if (error.code === 'UPLOADS_DISABLED') {
      return 'Загрузка картинок выключена на сервере. Вставь ссылку.';
    }
    return `Сервер ответил ошибкой ${error.status}: ${error.message}`;
  }
  if (error instanceof TypeError) {
    return 'Сервер не отвечает. Проверь, что бэкенд запущен.';
  }
  return 'Что-то пошло не так. Попробуй ещё раз.';
}

function conflictText(message: string) {
  if (message.includes('category')) {
    return 'В этой категории ещё есть карточки. Сначала перенеси или удали их.';
  }
  if (message.includes('exercise type')) {
    return message.includes('slug')
      ? 'Тип с таким slug уже есть.'
      : 'У этого типа ещё есть упражнения. Сначала перенеси или удали их.';
  }
  if (message.includes('sessions')) {
    return 'По этому упражнению уже есть занятия детей, его нельзя удалить.';
  }
  return message;
}
