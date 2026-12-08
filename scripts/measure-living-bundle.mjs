// Run after npm run build (webpack). Count each lazy file once per scenario.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const build = process.env.NEXT_BUILD_DIR || '.next'
const read = file => readFileSync(join(build, file))
const manifest = JSON.parse(read('react-loadable-manifest.json').toString())
const entries = Object.entries(manifest).filter(([key]) => key.startsWith('components/living/'))
if (!entries.length) throw new Error('Nessuna scena nel manifest webpack')

const sizes = new Map()
function measure(name, files) {
  let total = 0
  for (const file of new Set(files)) {
    if (!sizes.has(file)) sizes.set(file, gzipSync(read(file), { level: 9 }).length)
    total += sizes.get(file)
  }
  console.log(name, total, 'byte gzip')
}

for (const [key, { files }] of entries) measure(key, files)
measure('Dashboard', entries.filter(([key]) => /FieldScene|Growth|Weather/.test(key)).flatMap(([, item]) => item.files))
measure('Tutte le scene', entries.flatMap(([, item]) => item.files))

for (const route of ['page', '(auth)/login/page']) {
  const page = read('server/app/' + route + '_client-reference-manifest.js').toString()
  measure(route, [...sizes.keys()].filter(file => page.includes(file)))
}
