import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import type { Ctx } from '../src/map/ink'
import { drawEditorQR, editorLink } from '../src/map/qr'

// Fingerprints of the 29 × 29 grids independently scanned with Vision and Core Image.
const verified = {
  zh: ['https://runi-jiang.com/travel', '2c48abd6bb1ad27b8bdeb1dc24f977ba4758770ea7e7886ce0addf1b60d36589'],
  en: ['https://runi-jiang.com/travel/en', '37e32b363d4c6bf03be7106f0daf27d06adc6306bbcf19e21024cfdff8213493'],
}

for (const lang of ['zh', 'en'] as const) {
  test('QR points only to the public ' + lang + ' editor and keeps a four-module quiet zone', () => {
    const [url, fingerprint] = verified[lang]
    assert.equal(editorLink(lang), url)
    for (const side of [111, 120, 147, 148, 170, 296]) {
      const pitch = Math.floor(side / 37)
      const inset = Math.floor((side - 29 * pitch) / 2)
      const bits = new Uint8Array(29 * 29)
      let depth = 0
      let white = false
      const ctx = {
        fillStyle: '',
        save() {
          depth++
        },
        restore() {
          depth--
        },
        getTransform: () => ({ a: 2 / 3, b: 0, c: 0, d: 2 / 3, e: 0.2, f: 0.8 }),
        setTransform(...args: number[]) {
          assert.deepEqual(args, [1, 0, 0, 1, 10, 21])
        },
        fillRect(x: number, y: number, w: number, h: number) {
          assert.equal(depth, 1)
          if (!white) {
            assert.equal(this.fillStyle, '#ffffff')
            assert.deepEqual([x, y, w, h], [0, 0, side, side])
            white = true
            return
          }
          assert.equal(this.fillStyle, '#101820')
          assert.deepEqual([w, h], [pitch, pitch])
          assert.ok(Math.min(x, y, side - x - w, side - y - h) >= 4 * pitch)
          const col = (x - inset) / pitch
          const row = (y - inset) / pitch
          assert.ok(Number.isInteger(col) && Number.isInteger(row))
          bits[row * 29 + col] = 1
        },
      }
      drawEditorQR(ctx as unknown as Ctx, 15, 30, side * 1.5, lang)
      assert.equal(depth, 0)
      assert.equal(createHash('sha256').update(bits).digest('hex'), fingerprint)
    }
  })
}
