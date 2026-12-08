/** TW-02 / RI-05: synthetic decoded P3 HEIC exercises the actual conversion pipeline. */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { expect, test, vi } from 'vitest'
import { convertFile } from '../../src/core/convert'
import { attachIccToPng, decodeHeic } from '../../src/core/heif'
import { downscaledMae } from '../helpers/image'
import { useTempDir } from '../helpers/tmp'

vi.mock('../../src/core/heif', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/heif')>()
  return { ...actual, decodeHeic: vi.fn(), attachIccToPng: vi.fn(actual.attachIccToPng) }
})
const tmp = useTempDir('tw02-gif')
test('RI-05: HEIC ICC is attached before GIF sRGB conversion; output matches tagged reference and differs from untagged pixels', async () => {
  const width = 64, height = 64
  const data = Buffer.alloc(width * height * 4)
  const colours = [[220, 100, 50], [50, 180, 90], [120, 60, 200], [200, 80, 140]]
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const colour = colours[(x < 32 ? 0 : 1) + (y < 32 ? 0 : 2)]
    data.set([...colour, 255], (y * width + x) * 4)
  }
  const raw = { width, height, channels: 4 as const }
  const p3 = await sharp(data, { raw }).withIccProfile('p3').png().toBuffer()
  const icc = (await sharp(p3).metadata()).icc!
  expect(icc !== undefined).toBe(true)
  vi.mocked(decodeHeic).mockResolvedValue({ width, height, data, hasAlpha: false, icc })
  const untagged = await sharp(data, { raw }).removeAlpha().png().toBuffer()
  const actualHeif = await vi.importActual<typeof import('../../src/core/heif')>('../../src/core/heif')
  const tagged = actualHeif.attachIccToPng(untagged, icc)
  const reference = await sharp(tagged).toColourspace('srgb').png().toBuffer()
  // Verify that this fixture distinguishes the bug from correct colour handling.
  expect(await downscaledMae(reference, untagged, 64, 64)).toBeGreaterThan(3)
  const source = join(tmp(), 'synthetic.heic')
  await writeFile(source, Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1'))
  const result = await convertFile(source, { format: 'gif', outputDir: join(tmp(), 'out') })
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error('synthetic HEIC conversion failed')
  expect(decodeHeic).toHaveBeenCalledOnce()
  expect(attachIccToPng).toHaveBeenCalledOnce()
  expect(vi.mocked(attachIccToPng).mock.calls[0][1].equals(icc)).toBe(true)
  const output = await readFile(result.outputPath)
  expect(await downscaledMae(output, reference, 64, 64)).toBeLessThan(1)
  const metadata = await sharp(output).metadata()
  expect(metadata.icc).toBeUndefined()
  expect(metadata.exif).toBeUndefined()
})
