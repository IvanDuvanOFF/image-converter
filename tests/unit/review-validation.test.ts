/** TW-02 / RI-07: directly exercise pure IPC validators without Electron. */
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { IpcValidationError, MAX_PATHS, isAbsolutePath, validateBatchId, validatePathList, validateSettingsPartial, validateStartBatchRequest } from '../../src/main/validation'
const path = join(process.cwd(), 'test.png')
const valid = { files: [{ path }], format: 'webp', quality: 80, outputDir: null }

test.each([undefined, null, [], 'x', 5])('RI-07: invalid request/settings shape %j', (value) => {
  expect(() => validateStartBatchRequest(value)).toThrow(IpcValidationError)
  expect(() => validateSettingsPartial(value)).toThrow(IpcValidationError)
})
test.each(['relative.png', '', `bad\0path`, `${path}\0`, 1, null, 'x'.repeat(32768)])('RI-07: invalid path rejected (relative, empty, NUL, type or overlong)', (value) => {
  expect(isAbsolutePath(value)).toBe(false)
  expect(() => validatePathList([value])).toThrow(IpcValidationError)
  expect(() => validateStartBatchRequest({ ...valid, files: [{ path: value }] })).toThrow(IpcValidationError)
  if (value !== null) {
    expect(() => validateStartBatchRequest({ ...valid, files: [{ path, sourceRoot: value }] })).toThrow(IpcValidationError)
    expect(() => validateSettingsPartial({ outputDir: value })).toThrow(IpcValidationError)
  }
})
test.each([null, {}, 'paths', 3])('RI-07: path list shape %j', (value) => {
  expect(() => validatePathList(value)).toThrow(IpcValidationError)
})
test.each([
  { files: null }, { files: [null] }, { files: [[]] }, { files: ['path'] },
  { format: 'heic' }, { format: 'WEBP' }, { format: null },
  { outputDir: undefined }, { outputDir: 'relative' }, { outputDir: `${path}\0` },
  { quality: '80' }, { quality: NaN }, { quality: Infinity }, { quality: undefined }
])('RI-07: invalid batch field %j', (patch) => {
  expect(() => validateStartBatchRequest({ ...valid, ...patch })).toThrow(IpcValidationError)
})
test('RI-07: path and request count limits reject oversized arrays', () => {
  expect(() => validatePathList(new Array(MAX_PATHS + 1).fill(path))).toThrow(IpcValidationError)
  expect(() => validateStartBatchRequest({ ...valid, files: new Array(MAX_PATHS + 1).fill({ path }) })).toThrow(IpcValidationError)
})
test.each([-1, 0, 50.4, 101])('RI-07: finite quality %s is clamped/rounded for requests and settings', (quality) => {
  const expected = Math.max(1, Math.min(100, Math.round(quality)))
  expect(validateStartBatchRequest({ ...valid, quality }).quality).toBe(expected)
  expect(validateSettingsPartial({ quality })).toEqual({ quality: expected })
})
test.each([{ format: 'heif' }, { outputDir: 'relative' }, { quality: '80' }, { quality: NaN }, { quality: Infinity }])(
  'RI-07: invalid settings field %j', (value) => expect(() => validateSettingsPartial(value)).toThrow(IpcValidationError))
test('RI-07: valid paths, requests and partial settings preserve allowed fields only', () => {
  expect(validatePathList([path])).toEqual([path])
  expect(validateStartBatchRequest({ ...valid, extra: true })).toEqual({ ...valid, files: [{ path, sourceRoot: null }] })
  expect(validateStartBatchRequest({ ...valid, files: [{ path, sourceRoot: process.cwd() }], outputDir: process.cwd() })).toMatchObject({ outputDir: process.cwd(), files: [{ path, sourceRoot: process.cwd() }] })
  expect(validateSettingsPartial({ extra: true })).toEqual({})
  expect(validateSettingsPartial({ format: 'jpeg', outputDir: null, quality: 50 })).toEqual({ format: 'jpeg', outputDir: null, quality: 50 })
})
test.each([null, undefined, 1, '', 'abc', 'a'.repeat(35), 'a'.repeat(37), 'z'.repeat(36), `${'a'.repeat(35)}\0`])(
  'RI-07: invalid batch identifier %j', (value) => expect(() => validateBatchId(value)).toThrow(IpcValidationError))
test('RI-07: valid batch identifier round trip', () => {
  const id = 'ABCDEF12-3456-7890-abcd-ef1234567890'
  expect(validateBatchId(id)).toBe(id)
})
