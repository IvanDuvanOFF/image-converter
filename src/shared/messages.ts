/** Stable failures shared across the worker, main process and renderer. */
export type ErrorCode =
  | 'unsupported-or-damaged' | 'image-too-large' | 'empty-file'
  | 'source-not-found' | 'source-not-readable' | 'source-is-folder' | 'source-locked'
  | 'folder-not-writable' | 'disk-full' | 'output-path-too-long' | 'no-free-name'
  | 'path-not-found' | 'path-not-accessible' | 'unsupported-file-type' | 'not-regular-path'
  | 'cancelled' | 'worker-gone' | 'invalid-argument' | 'untrusted-page'
  | 'no-files' | 'open-folder-failed' | 'operation-failed' | 'conversion-failed'

export interface Problem {
  code: ErrorCode
  path?: string
  extension?: string
}

const texts: Record<ErrorCode, string> = {
  'unsupported-or-damaged': 'Формат изображения не поддерживается или файл повреждён',
  'image-too-large': 'Изображение превышает ограничение в 268 мегапикселей',
  'empty-file': 'Файл пуст',
  'source-not-found': 'Исходный файл не найден',
  'source-not-readable': 'Нет доступа для чтения исходного файла',
  'source-is-folder': 'Вместо файла указана папка',
  'source-locked': 'Исходный файл занят другой программой',
  'folder-not-writable': 'Нет доступа к папке',
  'disk-full': 'Недостаточно места на диске',
  'output-path-too-long': 'Слишком длинный путь к результату',
  'no-free-name': 'Не удалось подобрать свободное имя результата',
  'path-not-found': 'Файл или папка не найдены',
  'path-not-accessible': 'Нет доступа к файлу или папке',
  'unsupported-file-type': 'Тип файла не поддерживается',
  'not-regular-path': 'Путь не является обычным файлом или папкой',
  cancelled: 'Отменено',
  'worker-gone': 'Модуль конвертации неожиданно остановился',
  'invalid-argument': 'Некорректные параметры запроса',
  'untrusted-page': 'Запрос от недоверенной страницы отклонён',
  'no-files': 'Нет файлов для конвертации',
  'open-folder-failed': 'Не удалось открыть папку',
  'operation-failed': 'Не удалось выполнить операцию',
  'conversion-failed': 'Не удалось сконвертировать изображение'
}

export function message(problem?: Problem): string {
  const text = texts[problem?.code ?? 'operation-failed'] ?? texts['operation-failed']
  if (problem?.path) return `${text} «${problem.path}»`
  if (problem?.extension) return `${text} (${problem.extension})`
  return text
}

export const messages = {
  appTitle: 'Конвертер изображений',
  pickFiles: 'Добавить изображения',
  pickOutputFolder: 'Выбрать папку сохранения',
  imagesFilter: 'Изображения',
  allFilesFilter: 'Все файлы'
} as const

/** Electron transports Error messages, but drops custom properties. */
export function describeIpcError(error: unknown): string {
  const raw = error instanceof Error ? error.message : ''
  const code = /image-converter-error:([a-z-]+)/.exec(raw)?.[1]
  return message(code && Object.hasOwn(texts, code) ? { code: code as ErrorCode } : undefined)
}
