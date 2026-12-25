import react from '@vitejs/plugin-react'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Puts the page's own script and style inside index.html, so the demo opens from any host as one page. */
const inlineEntry = (): Plugin => ({
  name: 'inline-entry',
  async writeBundle({ dir }) {
    const file = join(dir!, 'index.html')
    let page = await readFile(file, 'utf8')
    const script = /\s*<script type="module"[^>]*src="\.\/([^"]+)"><\/script>/.exec(page)!
    const style = /\s*<link rel="stylesheet"[^>]*href="\.\/([^"]+)">/.exec(page)!
    const [code, css] = await Promise.all([script, style].map(m => readFile(join(dir!, m[1]), 'utf8')))
    // Imports in the script were written relative to assets/, and now start from the page.
    const moved = code.replaceAll('import(`./', 'import(`./assets/').replaceAll('import("./', 'import("./assets/').replaceAll('</script', '<\\/script')
    page = page.replace(script[0], '').replace(style[0], () => `\n<style>${css}</style>`).replace('</body>', () => `<script type="module">${moved}</script>\n</body>`)
    await writeFile(file, page)
    await Promise.all([script, style].map(m => rm(join(dir!, m[1]))))
  },
})

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    plugins: [react(), ...(demo ? [inlineEntry()] : [])],
    base: './',
    resolve: { alias: { '#transport': new URL(demo ? './src/demo.ts' : './src/http.ts', import.meta.url).pathname } },
    build: {
      target: 'es2023', chunkSizeWarningLimit: 900, ...(demo && { modulePreload: false }),
      // Some hosts do not know the .mjs extension of the PDF worker.
      rollupOptions: { output: { assetFileNames: a => (a.names[0]?.endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]') } },
    },
    server: { proxy: { '/api': 'http://localhost:4100' } },
  }
})
