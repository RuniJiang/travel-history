// Print replacement rows for src/map/qr.ts using npm's offline qrcode-terminal 0.12.0.
// From the repository root, run node --import tsx scripts/qr.mjs
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { editorLink } from '../src/map/qr.ts'

const root = execFileSync('npm', ['root', '--global', '--offline'], { encoding: 'utf8' }).trim()
const require = createRequire(join(root, 'npm/package.json'))
const QRCode = require('qrcode-terminal/vendor/QRCode')
const levels = require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel')

for (const language of ['zh', 'en']) {
  const qr = new QRCode(3, levels.Q)
  qr.addData(editorLink(language))
  qr.make()
  const rows = qr.modules.map((row) => {
    const bits = row.reduce((word, black, x) => word | (Number(black) << x), 0)
    return '0x' + bits.toString(16).padStart(8, '0')
  })
  console.log(language + ': [')
  for (let i = 0; i < rows.length; i += 8) {
    console.log('  ' + rows.slice(i, i + 8).join(', ') + ',')
  }
  console.log('],')
}
