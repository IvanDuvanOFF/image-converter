/** TW-02 / RI-07: synthetic ISOBMFF associations and PNG iCCP wire format. */
import { crc32, inflateSync } from 'node:zlib'
import sharp from 'sharp'
import { expect, test } from 'vitest'
import { attachIccToPng, extractHeifIccProfile } from '../../src/core/heif'
import { readContainerMetadata } from '../helpers/metadata'

function box(type: string, ...payload: Buffer[]): Buffer {
  const body = Buffer.concat(payload)
  const header = Buffer.alloc(8)
  header.writeUInt32BE(body.length + 8)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, body])
}
const u16 = (n: number): Buffer => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b }
const u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }

function container(kind: string, wide: boolean, associated = true): Buffer {
  const primary = wide ? 70000 : 5
  const id = (n: number): Buffer => wide ? u32(n) : u16(n)
  const flags = Buffer.from([wide ? 1 : 0, 0, 0, wide ? 1 : 0])
  const association = (n: number, index: number): Buffer => Buffer.concat([id(n), Buffer.from([1]), wide ? u16(0x8000 | index) : Buffer.from([0x80 | index])])
  return box('meta', Buffer.alloc(4),
    box('pitm', Buffer.from([wide ? 1 : 0, 0, 0, 0]), id(primary)),
    box('iprp',
      box('ipco', box('colr', Buffer.from('profwrong-secondary')), box('colr', Buffer.from(`${kind}primary-icc`))),
      box('ipma', flags, u32(2), association(1, 1), association(associated ? primary : 2, 2))))
}

test.each(['prof', 'rICC'])('RI-07: extracts only associated primary %s ICC (8/16-bit associations, v0/v1 item ids)', (kind) => {
  for (const wide of [false, true]) {
    expect(extractHeifIccProfile(container(kind, wide))).toEqual(Buffer.from('primary-icc'))
    expect(extractHeifIccProfile(container(kind, wide, false))).toBeUndefined()
  }
})
test('RI-07: nclx and missing/malformed/truncated boxes have no ICC; no fallback to another image', () => {
  expect(extractHeifIccProfile(container('nclx', false))).toBeUndefined()
  expect(extractHeifIccProfile(box('meta', Buffer.alloc(4)))).toBeUndefined()
  const valid = container('prof', false)
  for (let length = 0; length < valid.length; length++) expect(extractHeifIccProfile(valid.subarray(0, length))).toBeUndefined()
  expect(extractHeifIccProfile(Buffer.from('ffffffffmeta', 'latin1'))).toBeUndefined()
})
test('RI-07: supports extended-size and end-of-file meta boxes and Uint8Array offsets', () => {
  const ordinary = container('prof', false)
  const extended = Buffer.alloc(16)
  extended.writeUInt32BE(1)
  extended.write('meta', 4)
  extended.writeBigUInt64BE(BigInt(ordinary.length + 8), 8)
  const large = Buffer.concat([extended, ordinary.subarray(8)])
  expect(extractHeifIccProfile(large)).toEqual(Buffer.from('primary-icc'))
  const zeroSize = Buffer.from(ordinary)
  zeroSize.writeUInt32BE(0)
  expect(extractHeifIccProfile(zeroSize)).toEqual(Buffer.from('primary-icc'))
  const padded = Buffer.concat([Buffer.alloc(7), ordinary, Buffer.alloc(9)])
  expect(extractHeifIccProfile(padded.subarray(7, 7 + ordinary.length))).toEqual(Buffer.from('primary-icc'))
})
test('RI-07: PNG iCCP is inserted after IHDR, deflated with correct CRC; pixels and existing chunks preserved', async () => {
  const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#3280a0' } }).png().toBuffer()
  const icc = Buffer.from('synthetic ICC bytes for lossless wire-format assertion')
  const original = Buffer.from(png)
  const tagged = attachIccToPng(png, icc)
  expect(png).toEqual(original)
  expect(tagged.subarray(0, 33)).toEqual(png.subarray(0, 33))
  const length = tagged.readUInt32BE(33)
  expect(tagged.toString('latin1', 37, 41)).toBe('iCCP')
  const data = tagged.subarray(41, 41 + length)
  expect(data.subarray(0, 13).toString('latin1')).toBe('ICC Profile\0\0')
  expect(inflateSync(data.subarray(13))).toEqual(icc)
  expect(tagged.readUInt32BE(41 + length)).toBe(crc32(tagged.subarray(37, 41 + length)) >>> 0)
  expect(tagged.subarray(45 + length)).toEqual(png.subarray(33))
  expect(readContainerMetadata(tagged).icc).toEqual(icc)
  expect(await sharp(tagged).raw().toBuffer()).toEqual(await sharp(png).raw().toBuffer())
})
test.each([Buffer.alloc(0), Buffer.alloc(32), Buffer.alloc(40)])('RI-07: invalid or short PNG remains untouched', (input) => {
  expect(attachIccToPng(input, Buffer.from('icc'))).toBe(input)
})
