/** TW-02: AC-3a v5 / D-8 / Q-7, every local phone sample, no metadata logging. */
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { expect, test } from 'vitest'
import { convertBatch } from '../../src/core'
import { attachIccToPng, decodeHeic } from '../../src/core/heif'
import { discoverHeicSamples } from '../helpers/fixtures'
import { downscaledMae, sha256File } from '../helpers/image'
import { readContainerMetadata } from '../helpers/metadata'
import { useTempDir } from '../helpers/tmp'

const tmp = useTempDir('tw02-phone')
const samples = discoverHeicSamples()
if (!samples.length) {
  test.skip('AC-3a: no local real-device *.heic/*.heif samples in tests/fixtures/heic; synthetic fixtures are excluded', () => {})
}
test.each(samples.map((path) => ({ path, name: basename(path) })))(
  'AC-3a / D-8: $name -> JPEG and WebP: decoded dimensions/pixels, ICC kept, EXIF/GPS stripped, source unchanged', async ({ path }) => {
    const hash = await sha256File(path)
    try {
      const decoded = await decodeHeic(await readFile(path))
      expect(decoded.width).toBeGreaterThan(0)
      expect(decoded.height).toBeGreaterThan(0)
      expect(decoded.data.length).toBe(decoded.width * decoded.height * 4)
      expect(decoded.icc !== undefined, 'real sample must contain ICC for AC-3a').toBe(true)
      const png = await sharp(decoded.data, { raw: { width: decoded.width, height: decoded.height, channels: 4 } }).png().toBuffer()
      const reference = attachIccToPng(png, decoded.icc!)
      for (const format of ['jpeg', 'webp'] as const) {
        const result = await convertBatch({ files: [{ path }], format, outputDir: join(tmp(), format) })
        expect(result).toMatchObject({ status: 'completed', succeeded: 1, failed: 0 })
        expect(result.files[0].status).toBe('done')
        const output = await readFile(result.files[0].outputPath!)
        const metadata = await sharp(output).metadata()
        expect([metadata.width, metadata.height]).toEqual([decoded.width, decoded.height])
        expect(metadata.icc?.equals(decoded.icc!), 'ICC byte-equal').toBe(true)
        expect(metadata.exif === undefined, 'no output EXIF block').toBe(true)
        expect(metadata.xmp === undefined, 'no output XMP').toBe(true)
        const independent = readContainerMetadata(output)
        expect(independent.hasExif).toBe(false)
        expect(independent.exif.hasGps).toBe(false)
        expect(independent.hasXmp).toBe(false)
        expect(independent.icc?.equals(decoded.icc!), 'independent ICC byte-equal').toBe(true)
        // Fixed MAE < 6 at 64px wide, matching AT-02: catches rotation/distortion/channel swaps.
        expect(await downscaledMae(reference, output, 64, Math.round(64 * decoded.height / decoded.width))).toBeLessThan(6)
      }
    } finally { expect(await sha256File(path)).toBe(hash) }
  })
