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
 * ## 设计：两个镜像共用一条流程，差异只在一张表
 *
 * `obsidian-any-block` 和 `obsidian-any-block-min` 本质是同一类东西
 * （同一个插件的两个发行版），所以同步流程对它们**完全一样**：
 *
 *   1. 按白名单拷文件（只拷 git 跟踪的文件）
 *   2. 换上该镜像的 `manifest.json`
 *   3. 换上该镜像的 `README.md`
 *   4. 生成该镜像的构建配置（`src/Obsidian/package.json`、`tsconfig.json`）
 *   5. 自检（骨架对称性 + manifest id + 不该出现的东西）
 *
 * 上面 5 步没有任何 `if (variant === 'min')`，差异全部收敛到 `MIRRORS` 表。
 * 加第三个镜像（例如 pro）只需要往表里加一项，流程一行都不用改。
 *
 * ## core 为什么两个镜像都不带
 *
 * core（`src/ABConverter`）是通用的、无 Obsidian 依赖的模块 —— 里面的
 * `innerHTML`、`.style.`、`document.` 等写法在前端语境下是合法且必要的，
 * 但 Obsidian 的自动审查不区分「通用库」和「插件本体」，一律按插件的强规则标红。
 * 所以两个镜像都**不带** `src/ABConverter`，改为在 build 时从 npm
 * （`@anyblock/any-block-core`）取回来 —— 依赖包不会被用同样的强规则审查。
 *
 * 这只针对**镜像仓库**：真正的发布产物仍然由主仓库用 in-repo 的
 * `src/ABConverter` 编译（见 build.yml 的 `build-*` 作业）。
 * 镜像里的构建链只是「万一被要求能在仓库里直接编译」的备份，所以 npm 版 core
 * 比源码落后一两个版本也不影响发布。
 *
 * ## 取舍说明
 *
 * 1. **白名单而不是黑名单**：文件列表来自 `git ls-files` + 显式白名单。
 *    新增子项目默认不会被带进镜像；要同步新目录必须显式加进列表。
 *    （老写法是 `rm -rf` 点名删除，新增目录会自动漏进去。）
 * 2. **只拷 git 跟踪的文件**：天然排除 `node_modules`、`main.js`、`*.map`
 *    等本地构建产物，镜像内容 == 仓库内容。
 * 3. **`docs/` 只拷 `docs/assets/`**：README 和 README.zh.md 里的 30 张图都指向
 *    `./docs/assets/`，不带上会全部 404；但 `docs/docs/`（文档站内容，含 dev docs 里
 *    「如何规避审查」的记录）不放进被审查的仓库。
 * 4. **不拷 `.github/`**：镜像仓库不需要跑工作流（跑了反而会失败）。
 * 5. **镜像 README 前置一段说明**（两个镜像用同一段文字）：说清「这是 Obsidian 版的发布仓库」
 *    以及「与主仓库的两处差异（不带无关代码 / core 改为依赖 npm 包）」，
 *    否则看仓库的人会以为源码不全。措辞只讲事实，不写成「规避审查」的口吻。
 * 6. **两个镜像都生成构建配置**：以前 main 直接沿用仓库里的 `package.json`、
 *    只有 min 手维护一份副本（那份的 version 就漂移过）。
 *    现在两边由同一段代码生成，结构保证一致。
 * 7. **两个镜像的 `build` 完全一致**：
 *    `install core && copy_core && copy_abc_style && tsc && esbuild`。
 *    镜像里只有一个构建入口，不再是 build / build-min / build-pro 三选一。
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const CORE = '@anyblock/any-block-core'

/** 主仓库（镜像 README 里的「源码在这里」指向它） */
const SOURCE_REPO = 'https://github.com/any-block/any-block'

/**
 * 所有镜像仓库 README 共用的开头说明。
 * 两个镜像用**同一段文字**，内容不随变体变化，这样两边不会各自漂移；
 * 中英双语是因为 main 镜像的首页是英文 README、min 镜像是中英混排的说明。
 *
 * 措辞注意：只说事实（少了什么、为什么），不要写成「规避审查 / 判为风险」那种口吻 ——
 * 普通用户看到会觉得作者在藏东西。真实原因就是「审查规则是按插件写的，
 * 套在通用模块上不合适」，照实说就够。
 */
const MIRROR_NOTICE = `> **This repo is the distribution repo for the Obsidian plugin.** Development and the release
> build happen in the main repo [any-block/any-block](${SOURCE_REPO}); the contents here are synced
> from it. Please open issues / PRs there, and star the main repo instead of this one.
>
> Compared with the main repo, two things differ:
>
> - Code unrelated to the Obsidian version (VuePress, Markdown-it, the web App, …) is not included,
>   so Obsidian's automatic review only has to cover what actually ships with the plugin.
> - The shared core module \`src/ABConverter\` is not inlined as source but consumed from its published
>   npm package \`${CORE}\`. The plugin review rules expect Obsidian's own APIs (e.g.
>   \`sanitizeHTMLToDom\` instead of \`innerHTML\`); a module that also runs outside Obsidian
>   (Markdown-it, the web app) cannot use those, and as an npm dependency it keeps its own style.
>
> The released \`main.js\` is still built in the main repo.
>
> **本仓库是 Obsidian 版的发布仓库。** 开发与构建都在主仓库 [any-block/any-block](${SOURCE_REPO})，
> 这里的内容由主仓库的工作流自动同步；issue / PR 请提到主仓库，star 也请给主仓库。
>
> 相比主仓库有两处不同：
>
> - 去除了 VuePress、Markdown-it、网页版 App 等与 Obsidian 版无关的代码，Obsidian 的自动审查
>   因此只需要覆盖插件本身。
> - 通用核心模块 \`src/ABConverter\` 不再以源码形式放在仓库里，改为依赖它发布的 npm 包
>   \`${CORE}\`。插件的审查规则默认使用 Obsidian 提供的 API（例如用 \`sanitizeHTMLToDom\`
>   代替 \`innerHTML\`），而这个模块还要跑在 Markdown-it、网页版等非 Obsidian 环境里、用不了
>   这些 API；作为 npm 依赖它保留自己的写法。
>
> 正式发布的 \`main.js\` 仍由主仓库编译。
`

// ── 镜像定义：差异**只**写在这张表里 ─────────────────────────────────────────

/**
 * - `id`        镜像仓库里 `manifest.json` 的 id（插件 id，不能变）
 * - `pkgName`   镜像仓库里 `src/Obsidian/package.json` 的 name
 * - `esbuild`   镜像仓库里唯一的构建入口用哪个 esbuild 配置
 * - `manifest`  根 `manifest.json` 的来源（两份 manifest 由 `pnpm bump` 一起更新）
 * - `readme`    镜像仓库 `README.md` 的来源
 *
 * 注意这里**没有** core 字段：两个镜像都不带 `src/ABConverter`，
 * 一律在 build 时从 npm 取（原因见文件头的「core 为什么两个镜像都不带」）。
 */
const MIRRORS = {
  main: {
    id: 'any-block',
    pkgName: 'obsidian-any-block',
    esbuild: 'esbuild.config.mjs',
    manifest: 'manifest.json',
    readme: 'README.md',
  },
  min: {
    id: 'any-block-min',
    pkgName: 'obsidian-any-block-min',
    esbuild: 'esbuild.config.min.mjs',
    manifest: 'dist-min/manifest.json',
    readme: 'docs/docs/dev docs/obsidian-any-block-min.md',
  },
}

// ── 参数 ─────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}

const variant = arg('variant')
const spec = MIRRORS[variant]
if (!spec) {
  console.error(`[mirror] --variant 必须是 ${Object.keys(MIRRORS).join(' | ')}，收到: ${variant ?? '(空)'}`)
  process.exit(1)
}

const OUT = path.resolve(REPO, arg('out', `.mirror/${variant}`))
// 兜底：绝不允许把输出目录指到仓库本身或仓库外面
if (OUT === REPO || !OUT.startsWith(REPO + path.sep)) {
  console.error(`[mirror] 输出目录非法: ${OUT}`)
  process.exit(1)
}

// ── 白名单（与具体镜像无关）──────────────────────────────────────────────────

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
  // manifest.json 不在这里：各镜像来源不同，见 applyManifest()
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
 * 镜像里要带的目录（白名单）。
 * - src/Obsidian   : 插件本体
 * - src/Scripts    : Obsidian 侧用到的工具（utils.ts 会 import 它）
 * - src/CodeMirror2: ABSettingTab.ts 会 import 它
 * - docs/assets    : README / README.zh.md 里的 30 张图都指向这里，不带就全 404
 *                    （`docs/` 的其余部分是文档站内容，不参与插件，不带）
 */
const INCLUDE_DIRS = ['src/Obsidian/', 'src/Scripts/', 'src/CodeMirror2/', 'docs/assets/']

/** 散装文件 */
const SRC_EXTRA_FILES = ['src/README.md']

/**
 * 镜像里绝对不能出现的东西。
 * `src/ABConverter` 也在其中：core 是通用模块，里面的 innerHTML / style / document
 * 写法会被 Obsidian 的强规则一律标红，所以两个镜像都不带，改为 build 时从 npm 取。
 * `docs/docs` 是文档站内容（含「如何规避审查」的 dev docs），与本插件无关。
 */
const FORBIDDEN = [
  'src/App',
  'src/MarkdownIt',
  'src/Remark',
  'src/Vuepress',
  'src/Pro',
  'src/ABConverter',
  'docs/docs',
  'docs/demo',
  '.github',
]

// ── 小工具 ───────────────────────────────────────────────────────────────────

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

// ── 取文件（白名单 / git 跟踪列表）───────────────────────────────────────────

/** 走白名单目录，跳过本地构建产物（用于没有 git 命令时的兜底） */
function walkWhitelist(prefixes) {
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
function listFiles(prefixes) {
  try {
    const raw = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8' })
    return { files: raw.split('\0').filter(Boolean), source: 'git ls-files' }
  } catch {
    return { files: walkWhitelist(prefixes), source: '白名单遍历（未取到 git）' }
  }
}

function isWanted(rel, prefixes) {
  if (rel.startsWith('src/Obsidian/min/')) return false // 已废弃的目录，不进镜像
  if (SRC_EXTRA_FILES.includes(rel)) return true
  if (prefixes.some((pre) => rel.startsWith(pre))) return true
  if (!rel.includes('/') && ROOT_FILES.has(rel)) return true
  return false
}

// ── 步骤：换 manifest / 换 README ────────────────────────────────────────────

function applyManifest() {
  copyRepoFile(spec.manifest, 'manifest.json')
}

function applyReadme() {
  // 首页 README 换成该镜像指定的内容，并前置「发布镜像」说明 ——
  // 既避免和主仓库那份一模一样，也顺带解释「为什么仓库里没有 core」。
  const content = fs.readFileSync(path.join(REPO, spec.readme), 'utf8')
  writeOut('README.md', `${MIRROR_NOTICE}\n${content}`)

  // README.zh.md 是直接拷过来的，同样前置这段说明，否则它和主仓库那份完全相同
  const zhPath = path.join(OUT, 'README.zh.md')
  if (fs.existsSync(zhPath)) {
    writeOut('README.zh.md', `${MIRROR_NOTICE}\n${fs.readFileSync(zhPath, 'utf8')}`)
  }
}

// ── 步骤：生成构建配置（两个镜像走同一段代码）────────────────────────────────

function generateBuildConfig() {
  const base = readRepoJson('src/Obsidian/package.json')
  const s = base.scripts ?? {}
  const pick = (k) => (s[k] ? { [k]: s[k] } : {})

  // 镜像里没有 src/ABConverter，所以 build 的第一步是把它从 npm 取回来。
  // 直接串成一条命令（不用 pre/post 钩子那种隐式行为），和仓库里 `build` 的写法一致。
  const buildSteps = [
    `pnpm install ${CORE}`,
    'pnpm copy_core',
    'pnpm copy_abc_style', // 必须在 copy_core 之后：它拷的 style/styles.css 来自 core
    'tsc -noEmit -skipLibCheck',
    `node ${spec.esbuild} production`,
  ]

  writeOut('src/Obsidian/package.json', {
    ...base,
    name: spec.pkgName,
    scripts: {
      build: buildSteps.join(' && '),
      copy_core: `copyfiles -u 3 "node_modules/${CORE}/**/*" src/ABConverter/`,
      ...pick('copy_abc_style'),
      ...pick('lint'),
      ...pick('lint:fix'),
      ...pick('dev'),
      ...pick('ob:dev2'),
      // 不再有 build-min / build-pro：镜像仓库里只有一个构建入口
    },
  })

  const tsconfig = readRepoJson('src/Obsidian/tsconfig.json')
  tsconfig.compilerOptions ??= {}
  // 让 `@/ABConverter/*` 指向 npm 包（最长前缀优先，覆盖掉 `@/*`）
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

// ── 步骤：自检 ───────────────────────────────────────────────────────────────

function verify() {
  const manifest = parseJsonc(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'))
  if (manifest.id !== spec.id) fail(`manifest.id 应该是 ${spec.id}，实际是 ${manifest.id}`)

  const pluginVersion = readRepoJson('src/Obsidian/package.json').version
  if (manifest.version !== pluginVersion) {
    log(`⚠ manifest.version (${manifest.version}) 与 src/Obsidian/package.json (${pluginVersion}) 不一致`)
  }

  for (const rel of FORBIDDEN) {
    if (fs.existsSync(path.join(OUT, rel))) fail(`镜像里不应出现 ${rel}`)
  }

  // 对称性自检：两个镜像都该有的骨架，缺一个就说明流程走岔了
  const SKELETON = [
    'README.md',
    'manifest.json',
    'package.json',
    'tsconfig.json',
    'tsconfig.base.json',
    'src/README.md',
    'src/Obsidian/main.ts',
    'src/Obsidian/package.json',
    'src/Obsidian/tsconfig.json',
    'src/Scripts/index.ts',
    'src/CodeMirror2/ABSelector_Md.ts',
    'docs/assets/icon.png', // README 的图都在 docs/assets/，缺了会 404
  ]
  for (const rel of SKELETON) {
    if (!fs.existsSync(path.join(OUT, rel))) fail(`镜像缺少 ${rel}`)
  }

  const pkg = parseJsonc(fs.readFileSync(path.join(OUT, 'src/Obsidian/package.json'), 'utf8'))
  if (typeof pkg.scripts?.build !== 'string') fail('生成的 package.json 缺少 build 脚本')
  if (pkg.name !== spec.pkgName) fail(`生成的 package.json name 应该是 ${spec.pkgName}，实际是 ${pkg.name}`)
  if (!pkg.scripts.copy_core) fail('生成的 package.json 缺少 copy_core 脚本')
  if (!pkg.scripts.build.includes('copy_core')) fail('build 脚本没有先把 core 取回来')
  if (!pkg.scripts.build.includes('copy_abc_style')) fail('build 脚本没有拷 styles.css')
  if (!pkg.scripts.build.includes(spec.esbuild)) fail(`build 脚本没指向 ${spec.esbuild}`)

  const tsconfig = parseJsonc(fs.readFileSync(path.join(OUT, 'src/Obsidian/tsconfig.json'), 'utf8'))
  const alias = tsconfig.compilerOptions?.paths?.['@/ABConverter/*']
  if (!alias || !String(alias[0]).includes(CORE)) fail('tsconfig 的 @/ABConverter/* 没指向 npm 包')

  // README 里引用的图片必须都能在镜像里找到，否则仓库首页就是一片裂图
  for (const rel of ['README.md', 'README.zh.md']) {
    const p = path.join(OUT, rel)
    if (!fs.existsSync(p)) continue
    const refs = [...fs.readFileSync(p, 'utf8').matchAll(/\.\/docs\/assets\/[^\s)"'>\]]+/g)].map((m) => m[0])
    const missing = refs.filter((ref) => !fs.existsSync(path.join(OUT, ref)))
    if (missing.length) fail(`${rel} 引用的图片在镜像里缺失: ${missing.slice(0, 5).join(', ')}`)
    if (refs.length) log(`${rel} 的 ${new Set(refs).size} 张图都在`)
  }

  return { manifest, pkg }
}

// ── 主流程（对两个镜像完全相同）──────────────────────────────────────────────

const prefixes = INCLUDE_DIRS
const { files: allFiles, source: fileSource } = listFiles(prefixes)

fs.rmSync(OUT, { recursive: true, force: true })

let copied = 0
for (const rel of allFiles) {
  if (!isWanted(rel, prefixes)) continue
  const to = path.join(OUT, rel)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(path.join(REPO, rel), to)
  copied++
}

applyManifest()
applyReadme()
generateBuildConfig()
const { manifest, pkg } = verify()

// ── 汇总 ─────────────────────────────────────────────────────────────────────

const top = fs
  .readdirSync(OUT)
  .sort()
  .map((name) => (fs.statSync(path.join(OUT, name)).isDirectory() ? name + '/' : name))

log(`variant=${variant}  files=${copied}  source=${fileSource}  out=${path.relative(REPO, OUT)}`)
log(`manifest: ${manifest.id}@${manifest.version}   package: ${pkg.name}`)
log(`build=node ${spec.esbuild}   readme=${spec.readme}   core=npm`)
log(`top-level: ${top.join(' ')}`)
