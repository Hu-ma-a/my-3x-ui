import { build } from 'esbuild'
import path from 'node:path'
import fs from 'node:fs'

const root = process.cwd()
const tmp = path.join(root, '.tmp')
fs.mkdirSync(tmp, { recursive: true })
process.env.TEMP = tmp
process.env.TMP = tmp

await build({
  entryPoints: [path.join(root, 'src/island.tsx')],
  absWorkingDir: root,
  bundle: true,
  format: 'iife',
  globalName: 'PortalGlassUserMenuBundle',
  outfile: path.join(root, 'dist/glass-widget.js'),
  jsx: 'automatic',
  platform: 'browser',
  target: ['es2020'],
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
})
console.log('JS build done')
