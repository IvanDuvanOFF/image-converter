/** TW-02: RI-04 fallback commits and races. Real fs except injected link failures. */
import { constants } from 'node:fs'
import { copyFile, link, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { commitOutput, releaseName, reserveOutputName } from '../../src/core/output'
import { useTempDir } from '../helpers/tmp'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, link: vi.fn(actual.link), copyFile: vi.fn(actual.copyFile) }
})
const tmp = useTempDir('tw02-output')
afterEach(() => vi.mocked(link).mockReset())
afterEach(() => vi.mocked(copyFile).mockClear())

test.each(['EISDIR', 'EPERM', 'ENOTSUP', 'EXDEV', 'EINVAL', 'ENOSYS', 'EACCES'])(
  'RI-04: link %s -> exclusive copy, collision retries, existing bytes preserved', async (code) => {
    vi.mocked(link).mockRejectedValue(Object.assign(new Error('injected link failure'), { code }))
    const dir = tmp()
    const temp = join(dir, 'finished.tmp')
    await writeFile(temp, 'new image bytes')
    const reserved = await reserveOutputName(dir, 'photo', '.webp')
    // Another writer wins after our reservation: COPYFILE_EXCL must protect it.
    await writeFile(reserved, 'other writer bytes')
    let final: string | undefined
    try {
      final = await commitOutput(temp, reserved, 'photo', '.webp')
      expect(final).toBe(join(dir, 'photo (1).webp'))
      expect(await readFile(reserved, 'utf8')).toBe('other writer bytes')
      expect(await readFile(final, 'utf8')).toBe('new image bytes')
      expect((await readdir(dir)).sort()).toEqual(['photo (1).webp', 'photo.webp'])
      expect(copyFile).toHaveBeenCalledWith(temp, reserved, constants.COPYFILE_EXCL)
      expect(copyFile).toHaveBeenCalledWith(temp, final, constants.COPYFILE_EXCL)
    } finally {
      releaseName(reserved)
      if (final) releaseName(final)
    }
  })

test('RI-04: link EEXIST retries the next name without copying over the winner', async () => {
  const dir = tmp()
  const temp = join(dir, 'finished.tmp')
  await writeFile(temp, 'new')
  const reserved = await reserveOutputName(dir, 'photo', '.webp')
  await writeFile(reserved, 'winner')
  vi.mocked(link).mockRejectedValueOnce(Object.assign(new Error('race'), { code: 'EEXIST' }))
    .mockImplementation(async (source, target) => {
      const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
      return actual.link(source, target)
    })
  let final: string | undefined
  try {
    final = await commitOutput(temp, reserved, 'photo', '.webp')
    expect(final).toBe(join(dir, 'photo (1).webp'))
    expect(await readFile(reserved, 'utf8')).toBe('winner')
    expect(await readFile(final, 'utf8')).toBe('new')
    expect(copyFile).not.toHaveBeenCalled()
    expect((await readdir(dir)).sort()).toEqual(['photo (1).webp', 'photo.webp'])
  } finally {
    releaseName(reserved)
    if (final) releaseName(final)
  }
})
