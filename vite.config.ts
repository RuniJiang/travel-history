import { readFileSync } from 'node:fs'
import { build, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Keep attribution and licence texts inside every offline copy.
const dependencies = [
  'react',
  'react-dom',
  'scheduler',
  'd3-geo',
  'd3-array',
  'internmap',
  'lucide-react',
  'mediabunny',
  '@fontsource/caveat',
  '@fontsource-variable/nunito',
]
const notices = [
  'Travel History · Editor and additional illustrations © 2026 Runi Jiang · MIT',
  'Based on Travel Map by lan1177 · https://github.com/lan1177/travel-map/tree/a3f0398365029a3c3af2d494031db9664f0ad865',
  'The globe, original 82 place stickers and UFO artwork come from Travel Map. The UFO image was cropped.',
  readFileSync('LICENSE', 'utf8'),
  'Map data: Natural Earth · https://www.naturalearthdata.com',
  'Places: OurAirports, U.S. Census Bureau, Natural Earth, GeoNames (CC BY 4.0, https://www.geonames.org/1799688/), © OpenStreetMap contributors (https://www.openstreetmap.org/copyright).',
  'Mediabunny source: https://github.com/Vanilagy/mediabunny',
  'Mediabunny source package: https://registry.npmjs.org/mediabunny/-/mediabunny-' +
    JSON.parse(readFileSync('node_modules/mediabunny/package.json', 'utf8')).version +
    '.tgz',
  'Zhongnan Mountains (Nanwutai): localized and used as a representative point. GeoNames https://www.geonames.org/1799688/ CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
  'Xiaoruo Village marker: © OpenStreetMap contributors, https://www.openstreetmap.org/node/13299023118',
  'Nara and Nara Park: UNGEGN https://ungegn.un.org/dashboard/cities/details?id=1399 and Japan Travel https://en.japantravel.com/places/nara/nara-park/56',
  readFileSync('src/art/fonts/WenKai-OFL.txt', 'utf8'),
  ...dependencies.map((name) => name + '\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8')),
].join('\n\n')

export default defineConfig({
  base: './',
  server: {
    fs: {
      // Keep the Vite defaults and exclude local projects, recordings and backups from the dev server.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/personal/**',
        '**/output/**',
        '*.travel.json',
        '*.{gpx,mp4,m4v,mov,webm,m4a,mp3,wav,heic,zip}',
      ],
    },
  },
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'journey-shell',
      transformIndexHtml: (html) =>
        html.replace(
          '</head>',
          () =>
            '<script type="application/json" id="notices">' +
            JSON.stringify(notices).replaceAll('<', '\\u003c') +
            '</script></head>'
        ),
      configureServer(server) {
        server.middlewares.use('/offline.html', async (_req, res, next) => {
          try {
            const result = await build({ build: { write: false }, logLevel: 'error' })
            const html = Array.isArray(result) ? result[0] : result
            const entry = 'output' in html ? html.output.find((f) => f.fileName === 'index.html') : null
            if (entry?.type !== 'asset') throw Error('未能生成离线文件')
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
            res.end(entry.source)
          } catch (error) {
            next(error)
          }
        })
      },
    },
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 11500 },
})
