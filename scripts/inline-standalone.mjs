import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const distDir = path.join(root, 'dist-standalone')
const htmlPath = path.join(distDir, 'index.html')
let html = await readFile(htmlPath, 'utf8')

const scriptMatch = html.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/)
const styleMatch = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)

if (!scriptMatch) {
  throw new Error('Standalone build did not produce a module script')
}

const scriptPath = path.join(distDir, scriptMatch[1].replace(/^\.\//, ''))
const script = (await readFile(scriptPath, 'utf8')).replace(/<\/script/gi, '<\\/script')
html = html.replace(scriptMatch[0], () => `<script type="module">${script}</script>`)

if (styleMatch) {
  const stylePath = path.join(distDir, styleMatch[1].replace(/^\.\//, ''))
  const style = (await readFile(stylePath, 'utf8')).replace(/<\/style/gi, '<\\/style')
  html = html.replace(styleMatch[0], () => `<style>${style}</style>`)
}

const outputPath = path.join(distDir, 'AI病历质控系统_离线演示.html')
await writeFile(outputPath, html)
console.log(`Standalone HTML: ${outputPath}`)
console.log(`Size: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`)
