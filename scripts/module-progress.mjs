import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve('docs/moduli')
const read = file => readFileSync(resolve(root, file), 'utf8')
const plans = readdirSync(root).filter(name => /^\d\d-.*\.md$/.test(name)).sort()
assert.equal(plans.length, 11)
const registry = read('../../config/capabilities.ts')
const map = read('FUNZIONI.md')
const master = read('README.md')
const lines = ['| Modulo | Attività concluse | Prima verifica aperta |', '|---|---:|---|']
let closed = 0
let cases = 0
let passed = 0
for (const [index, file] of plans.entries()) {
  const spec = read(file)
  const number = String(index + 1).padStart(2, '0')
  assert.equal(file.slice(0, 2), number)
  const id = file.slice(3, -3)
  const capability = registry.split('\n').find(line => line.includes("id: '" + id + "'"))
  assert.ok(capability, file)
  const title = spec.split('\n')[0].slice(2)
  assert.ok(map.includes('[' + title + '](' + file + ')'), file)
  assert.ok(spec.includes('/app/') && capability.includes(spec.split('Percorso `')[1].split('`')[0]), file)
  const tasks = [...spec.matchAll(/^- \[([ x])\] (\d\d\.\w+) (.+)$/gm)]
  assert.ok(tasks.length >= 3 && tasks.at(-2)[2] === number+'.V' && tasks.at(-1)[2] === number+'.R', file)
  assert.equal(new Set(tasks.map(task => task[2])).size, tasks.length, file)
  // The final preview and release checks are separate from numbered functional cases.
  const functional = tasks.filter(task => /^\d{2}\.\d+$/.test(task[2]))
  cases += functional.length
  passed += functional.filter(task => task[1] === 'x').length
  const remaining = tasks.filter(task => task[1] === ' ')
  for (const [,status,key,text] of tasks) {
    assert.ok(key.startsWith(number + '.'), file)
    if (status === 'x') assert.ok(text.includes('[Verbale') || spec.includes('| '+key+' |'), 'Manca evidenza per '+key)
  }
  if (!remaining.length) {
    assert.ok(capability.includes("maturity: 'stable'"), file)
    closed++
  } else assert.equal(tasks.at(-1)[1], ' ', file)
  lines.push('| ['+title+']('+file+') | '+(tasks.length-remaining.length)+'/'+tasks.length+' | '+(remaining.length ? remaining[0][2]+' '+remaining[0][3] : 'Concluso')+' |')
}
for (const file of [...plans, 'FUNZIONI.md', 'README.md']) {
  for (const [,path,anchor] of read(file).matchAll(/\]\(([^)#]+)(?:#([^)]+))?\)/g)) {
    assert.ok(existsSync(resolve(root,path)),file+' → '+path)
    if (anchor) assert.ok(read(path).includes('id="'+anchor+'"') || read(path).toLowerCase().includes('## '+anchor), anchor)
  }
}
const block = /<!-- progress -->[\s\S]*?<!-- end -->/
assert.ok(block.test(master))
const summary = `Casi funzionali documentati come superati **${passed}/${cases}** · Casi funzionali aperti **${cases - passed}** · Moduli con collaudo finale completato **${closed}/${plans.length}**`
const next = master.replace(block, ['<!-- progress -->',summary,'',...lines,'<!-- end -->'].join('\n'))
if (process.argv.includes('--check')) assert.ok(next === master,'Riepilogo da aggiornare con npm run modules:sync')
else writeFileSync(resolve(root,'README.md'), next)
console.log(summary)
