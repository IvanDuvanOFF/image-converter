/**
 * AT-11: animation (Q-8).
 * Cases: TC-13 steps 1-5. Supports AC-3.
 *
 * Frame data via sharp multi-page support (`pages`, `delay`, `loop`, `page`).
 */
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { convertBatch, type OutputFormat } from '../../src/core'
import { ANIM_COLOURS, ANIM_DELAYS, ANIM_SIZE, writeAnimSet, type AnimSet } from '../helpers/fixtures'
import { closeTo, samplePixel } from '../helpers/image'
import { makeTempDir, removeDir } from '../helpers/tmp'

/** Per-channel tolerance for frame colours (GIF palette / lossy WebP). */
const COLOUR_TOLERANCE = 30
/** Frame delay tolerance (AT-11 item 2). */
const DELAY_TOLERANCE_MS = 10

let root: string
let anim: AnimSet
let counter = 0

async function assertAnimation(file: string, label: string): Promise<void> {
  const m = await sharp(file, { animated: true }).metadata()
  expect(m.pages, `${label}: pages`).toBe(5)
  expect(m.pageHeight ?? m.height, `${label}: page height`).toBe(ANIM_SIZE)
  expect(m.loop, `${label}: loop must be explicitly present and infinite`).toBe(0)
  expect(m.delay, `${label}: delays`).toHaveLength(5)
  m.delay!.forEach((d, k) => expect(Math.abs(d - ANIM_DELAYS[k]), `${label}: delay of frame ${k}`).toBeLessThanOrEqual(DELAY_TOLERANCE_MS))
  for (let k = 0; k < 5; k++) {
    const p = await samplePixel(file, ANIM_SIZE / 2, ANIM_SIZE / 2, { page: k })
    expect(closeTo(p, ANIM_COLOURS[k], COLOUR_TOLERANCE), `${label}: frame ${k} colour ${JSON.stringify(p)}`).toBe(true)
  }
}

beforeAll(async () => {
  root = await makeTempDir('at11')
  anim = await writeAnimSet(join(root, 'anim'))
  // AT-11 item 1: verify the fixtures themselves; a broken fixture fails the setup, not the product test.
  await assertAnimation(anim.gif, 'fixture counter-5.gif')
  await assertAnimation(anim.webp, 'fixture counter-5.webp')
  const single = await sharp(anim.singleGif, { animated: true }).metadata()
  expect(single.pages ?? 1).toBe(1)
})
afterAll(async () => {
  await removeDir(root)
})

async function convert(src: string, format: OutputFormat): Promise<string> {
  const result = await convertBatch({ files: [{ path: src }], format, outputDir: join(root, 'out', String(counter++)) })
  expect(result.files[0].status, result.files[0].error).toBe('done')
  return result.files[0].outputPath!
}

describe('AT-11 item 2: animation kept GIF <-> WebP (TC-13 steps 1-3)', () => {
  const rows: { from: 'gif' | 'webp'; to: OutputFormat }[] = [
    { from: 'gif', to: 'webp' },
    { from: 'webp', to: 'gif' },
    { from: 'gif', to: 'gif' },
    { from: 'webp', to: 'webp' }
  ]
  test.for(rows)('TC-13: counter-5 $from -> $to: 5 frames, frame colours, delays +-10 ms, loop 0', async ({ from, to }) => {
    const out = await convert(from === 'gif' ? anim.gif : anim.webp, to)
    await assertAnimation(out, `${from}->${to}`)
  })
})

describe('AT-11 item 3: animated input -> still formats use the first frame (TC-13 step 4)', () => {
  const rows = (['gif', 'webp'] as const).flatMap((from) => (['jpeg', 'png', 'avif', 'tiff'] as OutputFormat[]).map((to) => ({ from, to })))
  test.for(rows)('TC-13 step 4: counter-5 $from -> $to: single frame, red (first frame)', async ({ from, to }) => {
    const out = await convert(from === 'gif' ? anim.gif : anim.webp, to)
    const m = await sharp(out, { animated: true }).metadata()
    expect(m.pages ?? 1).toBe(1)
    expect([m.width, m.height]).toEqual([ANIM_SIZE, ANIM_SIZE])
    expect(closeTo(await samplePixel(out, ANIM_SIZE / 2, ANIM_SIZE / 2), ANIM_COLOURS[0], COLOUR_TOLERANCE)).toBe(true)
  })
})

describe('AT-11 item 4: single-frame GIF (TC-13 step 5)', () => {
  test('TC-13 step 5: single-frame.gif -> WebP: single-frame output', async () => {
    const out = await convert(anim.singleGif, 'webp')
    const m = await sharp(out, { animated: true }).metadata()
    expect(m.pages ?? 1).toBe(1)
    expect([m.width, m.height]).toEqual([ANIM_SIZE, ANIM_SIZE])
  })
})
