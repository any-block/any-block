#!/usr/bin/env node
/**
 * 生成「同步给 Obsidian 社区审查 / 发布」的镜像目录
 *
 * ## 为什么需要
 *
 * community.obsidian.md 的自动审查会扫描**仓库里的所有代码**。
 * 本仓库是 monorepo，`src/App`、`src/MarkdownIt`、`src/Remark`、`src/Vuepress`
 * 等子项目并不参与 Obsidian 插件的构建，却会被一起扫进审查报告，
 * 于是出现大量与该插件无关的警告。
 *
 * 因此这里裁出一棵「只含插件构成部分」的树，由工作流推到独立仓库，
 * 插件社区指向那些独立仓库即可。
 *
 * ## 用法
 *
 * ```bash
 * node .github/scripts/prepare-mirror.mjs --variant main --out .mirror/main
 * node .github/scripts/prepare-mirror.mjs --variant min  --out .mirror/min
 * ```
 *
 * - `main` — 完整版。保留 `src/ABConverter`（它是插件本体的一部分）。
 * - `min`  — min 版。**不带** `src/ABConverter`，改为在独立仓库里
 *   `prebuild` 时从 npm 安装 `@anyblock/any-block-core` 再复制回原位置，
 *   这样源码里的 `@/ABConverter/...` 引用一行都不用改。
 *   （npm 包不在审查的强规则范围内，同 markdown-it-any-block 的做法）
 *
 * ## 设计取舍
 *
 * 1. **白名单而不是黑名单**：文件列表来自 `git ls-files`，再按白名单过滤。
 *    新增子项目默认不会被带进镜像；要同步新目录必须显式加进下面的列表。
 *    （老写法是 `rm -rf` 点名删除，新增目录会自动漏进去。）
 * 2. **只拷 git 跟踪的文件**：天然排除 `node_modules`、`main.js`、`*.map`
 *    等本地构建产物，镜像内容 == 仓库内容。
 * 3. **不拷 `docs/`**：与本插件无关，且 `docs/docs/dev docs/` 里有
 *    「如何规避审查」的记录，不适合出现在被审查、被公开的镜像仓库里。
 * 4. **不拷 `.github/`**：镜像仓库不需要跑工作流（跑了反而会失败）。
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const CORE = '@anyblock/any-block-core'

// ─── 参数 ─────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}

const VARIANTS = ['main', 'min']
const variant = arg('variant')
if (!VARIANTS.includes(variant)) {
  console.error(`[mirror] --variant 必须是 ${VARIANTS.join(' | ')}，收到: ${variant ?? '(空)'}`)
  process.exit(1)
}

const OUT = path.resolve(REPO, arg('out', `.mirror/${variant}`))
// 兜底：绝不允许把输出目录指到仓库本身或仓库外面
if (OUT === REPO || !OUT.startsWith(REPO + path.sep)) {
  console.error(`[mirror] 输出目录非法: ${OUT}`)
  process.exit(1)
}

// ─── 白名单 ───────────────────────────────────────────────────────────────────

/** 根目录要带的文件（不在列表里的一律不带） */
const ROOT_FILES = new Set([
  '.editorconfig',
  '.eslintignore',
  '.eslintrc',
  '.gitattributes',
  '.gitignore',
  '.npmrc',
  'LICENSE',
  'README.md',
  'README.zh.md',
  'manifest.json',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  'tsconfig.json',
  'version-bump.mjs',
  'versions.json',
  'vite.config.mjs',
])

/**
 * src 下要带的目录。
 * - Obsidian   : 插件本体
 * - Scripts    : Obsidian 侧用到的工具（utils.ts 会 import 它）
 * - CodeMirror2: ABSettingTab.ts 会 import 它
 */
const SRC_ALWAYS = ['src/Obsidian/', 'src/Scripts/', 'src/CodeMirror2/']

/** 只有完整版才带的（min 版改从 npm 取） */
const SRC_MAIN_ONLY = ['src/ABConverter/']

/** src 下的散装文件 */
const SRC_EXTRA_FILES = ['src/README.md']

// ─── 小工具 ───────────────────────────────────────────────────────────────────

const log = (...a) => console.log('[mirror]', ...a)

function fail(msg) {
  console.error(`[mirror] 失败: ${msg}`)
  process.exit(1)
}

/** 去注释、去尾逗号的 JSON 解析（tsconfig.json 是 JSONC） */
function parseJsonc(text) {
  let out = ''
  let inStr = false
  let inLine = false
  let inBlock = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const n = text[i + 1]
    if (inLine) {
      if (c === '\n') {
        inLine = false
        out += c
      }
      continue
    }
    if (inBlock) {
      if (c === '*' && n === '/') {
        inBlock = false
        i++
      }
      continue
    }
    if (inStr) {
      out += c
      if (c === '\\') {
        out += text[++i]
        continue
      }
      if (c === '"') inStr = false
      continue
    }
    if (c === '"') {
      inStr = true
      out += c
      continue
    }
    if (c === '/' && n === '/') {
      inLine = true
      i++
      continue
    }
    if (c === '/' && n === '*') {
      inBlock = true
      i++
      continue
    }
    out += c
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'))
}

const readRepoJson = (rel) => parseJsonc(fs.readFileSync(path.join(REPO, rel), 'utf8'))

function writeOut(rel, content) {
  const to = path.join(OUT, rel)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.writeFileSync(to, typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n')
}

function copyRepoFile(rel, toRel = rel) {
  const from = path.join(REPO, rel)
  if (!fs.existsSync(from)) fail(`源文件不存在: ${rel}`)
  const to = path.join(OUT, toRel)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
}

// ─── 拷贝 ─────────────────────────────────────────────────────────────────────

const prefixes = [...SRC_ALWAYS, ...(variant === 'main' ? SRC_MAIN_ONLY : [])]

function wanted(rel) {
  if (rel.startsWith('src/Obsidian/min/')) return false // 由本脚本生成，不再手工维护
  if (SRC_EXTRA_FILES.includes(rel)) return true
  if (prefixes.some((pre) => rel.startsWith(pre))) return true
  if (!rel.includes('/') && ROOT_FILES.has(rel)) return true
  return false
}

/** 走白名单目录，跳过本地构建产物（用于没有 git 命令时的兜底） */
function walkWhitelist() {
  const SKIP_DIR = new Set(['node_modules', '.git'])
  // 已知的本地构建产物（注意：src/ABConverter/style/styles.css 是跟踪文件，不能按名字跳过）
  const SKIP_FILE = new Set(['src/Obsidian/main.js'])
  const out = []
  const walk = (rel) => {
    const abs = path.join(REPO, rel)
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const childRel = `${rel}/${ent.name}`
      if (ent.isDirectory()) {
        if (SKIP_DIR.has(ent.name)) continue
        walk(childRel)
      } else if (ent.isFile()) {
        if (SKIP_FILE.has(childRel)) continue
        if (ent.name.endsWith('.map')) continue
        out.push(childRel)
      }
    }
  }
  for (const pre of prefixes) {
    if (!fs.existsSync(path.join(REPO, pre))) continue
    walk(pre.replace(/\/$/, ''))
  }
  for (const rel of SRC_EXTRA_FILES) {
    if (fs.existsSync(path.join(REPO, rel))) out.push(rel)
  }
  for (const rel of ROOT_FILES) {
    if (fs.existsSync(path.join(REPO, rel))) out.push(rel)
  }
  return out
}

/** 优先用 git 的跟踪列表（精确排除构建产物）；拿不到 git 时退回白名单遍历 */
function listFiles() {
  try {
    const raw = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8' })
    return { files: raw.split('\0').filter(Boolean), source: 'git ls-files' }
  } catch {
    return { files: walkWhitelist(), source: '白名单遍历（未取到 git）' }
  }
}

const { files: allFiles, source: fileSource } = listFiles()

fs.rmSync(OUT, { recursive: true, force: true })

let copied = 0
for (const rel of allFiles) {
  if (!wanted(rel)) continue
  const to = path.join(OUT, rel)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(path.join(REPO, rel), to)
  copied++
}

// ─── 各变体的额外处理 ─────────────────────────────────────────────────────────

if (variant === 'min') {
  // 1. 清单用 min 版（dist-min/manifest.json 是随仓库跟踪的）
  copyRepoFile('dist-min/manifest.json', 'manifest.json')

  // 2. README 用 min 版说明
  copyRepoFile('docs/docs/dev docs/obsidian-any-block-min.md', 'README.md')

  // 3. 独立仓库里没有 src/ABConverter，改为从 npm 取 core 补回原位置。
  //    与 monorepo 内的目录结构保持一致，所以源码引用不用改。
  const base = readRepoJson('src/Obsidian/package.json')
  const s = base.scripts ?? {}
  const pick = (k) => (s[k] ? { [k]: s[k] } : {})

  writeOut('src/Obsidian/package.json', {
    ...base,
    name: 'obsidian-any-block-min',
    scripts: {
      // 注意顺序：copy_core 必须在 copy_abc_style 之前，
      // 因为后者拷贝的 style/styles.css 来自刚复制进来的 core。
      prebuild: `pnpm install ${CORE} && pnpm copy_core && pnpm copy_abc_style`,
      build: 'tsc -noEmit -skipLibCheck && node esbuild.config.min.mjs production',
      copy_core: `copyfiles -u 3 "node_modules/${CORE}/**/*" src/ABConverter/`,
      ...pick('lint'),
      ...pick('lint:fix'),
      ...pick('dev'),
      ...pick('ob:dev2'),
      ...pick('copy_abc_style'),
      // 不带 build-min / build-pro：镜像里没有 src/Pro，也不需要再区分完整/min
    },
  })

  // 4. tsconfig：让 `@/ABConverter/*` 指向 npm 包（最长前缀优先，覆盖掉 `@/*`）
  const tsconfig = readRepoJson('src/Obsidian/tsconfig.json')
  tsconfig.compilerOptions ??= {}
  tsconfig.compilerOptions.paths = {
    ...(tsconfig.compilerOptions.paths ?? {}),
    '@/ABConverter/*': [`./node_modules/${CORE}/*`],
  }
  // exclude 里指向 monorepo 其他子项目的条目（../App 之类）在镜像里并不存在，顺手去掉
  if (Array.isArray(tsconfig.exclude)) {
    tsconfig.exclude = tsconfig.exclude.filter((rel) =>
      fs.existsSync(path.resolve(OUT, 'src/Obsidian', rel)),
    )
  }
  writeOut('src/Obsidian/tsconfig.json', tsconfig)
}

// ─── 自检 ─────────────────────────────────────────────────────────────────────

const expectId = variant === 'main' ? 'any-block' : 'any-block-min'
const manifest = parseJsonc(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'))
if (manifest.id !== expectId) {
  fail(`manifest.id 应该是 ${expectId}，实际是 ${manifest.id}`)
}

const pluginVersion = readRepoJson('src/Obsidian/package.json').version
if (manifest.version !== pluginVersion) {
  log(`⚠ manifest.version (${manifest.version}) 与 src/Obsidian/package.json (${pluginVersion}) 不一致`)
}

const FORBIDDEN = ['src/App', 'src/MarkdownIt', 'src/Remark', 'src/Vuepress', 'src/Pro', 'docs', '.github']
for (const rel of FORBIDDEN) {
  if (fs.existsSync(path.join(OUT, rel))) fail(`镜像里不应出现 ${rel}`)
}

if (variant === 'min' && fs.existsSync(path.join(OUT, 'src/ABConverter'))) {
  fail('min 变体不应该带 src/ABConverter（应改由 prebuild 从 npm 取）')
}
if (variant === 'main' && !fs.existsSync(path.join(OUT, 'src/ABConverter'))) {
  fail('main 变体应该带 src/ABConverter')
}

// ─── 汇总 ─────────────────────────────────────────────────────────────────────

const top = fs
  .readdirSync(OUT)
  .sort()
  .map((name) => (fs.statSync(path.join(OUT, name)).isDirectory() ? name + '/' : name))

log(`variant=${variant}  files=${copied}  source=${fileSource}  out=${path.relative(REPO, OUT)}`)
log(`manifest: ${manifest.id}@${manifest.version}`)
log(`top-level: ${top.join(' ')}`)
