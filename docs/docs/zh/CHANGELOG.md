# AnyBlock 更新日志

按时间倒序展示

## 3.5.5 (2026-12-13)

> 只涉及发布方式与仓库结构，不影响插件功能

- Obsidian 版改为由独立仓库发布：`any-block/obsidian-any-block`（完整版）与 `any-block/obsidian-any-block-min`（min 版）。内容由主仓库工作流按白名单自动同步，只含插件构成部分，自动审查因此只覆盖插件本身
- 这两个仓库不再包含 core 模块源码，构建时改为依赖其发布的 npm 包；正式发布产物仍由主仓库编译
- 清理：废弃 `only-obsidian` 分支，`src/Obsidian/min/` 的手工副本改为脚本生成

## 3.5.4 (2026-11-20)

- fix
  - 同一页面在多个标签页中打开时，anyblock 显示异常 #219
    表现为其中一侧正常，另一侧不渲染 (直接显示块的源码)，或渲染后光标移进去不再显示源码、无法编辑
    - 原因: `file-open` 只在「活动文件改变」时触发，`layout-change` 只在布局结构变化时触发。
      同一文件的两个标签页之间切换时两者都不触发，非活动标签页的状态管理器因此永远补不上
    - 修复: 补充 `active-leaf-change` 监听，切标签页时按当前活动视图重建状态管理器
    - 备选方案: 给每个 `EditorView` 各配一个状态管理器，不依赖事件触发。
      但那样非焦点侧会一直保持活跃刷新，切走时的焦点变化会让它重渲染
      (例如原本光标停在 ab 块内正显示源码，切走后会变回渲染态)。
      保留「非焦点侧冻结、切换时再重建」更符合预期，且改动更小，故未采用
  - 设置面板的自定义处理器编辑提交异常

## 3.5.3 (2026-08-28)

- star-history 的文档修复
- Obsidian 审查针对优化

## 3.5.2 (2026-07-07)

- fix
  - 标签切换时会重复多余地创建 decorationField #215
    (切换次数较多且不关闭标签页重置的情况下可能会影响性能)

(3.5.1 有 bug，已撤回发布)

## 3.5.0 (2026-06-05)

> [!WARNING]
> BREAKECHANGE
> mdit 和 title 转 table 时，将默认使用非 fine 模式 (以前是 fine 模式)

- feat
  - 新增别名: `h2xxx` 和 `heading2xxx` 表示 `title2xxx`
  - `title2listdata` 和 `mdit2listdata` 将分别支持 fine 模式和 非 fine 模式
    见: `../dev%20docs/其他层级表示法.md`
    非 fine 模式使用 `title2Listdata` 和 `mdit2Listdata` 表示
- docs
  - github release 页的 CHANGELOG 地址改为 github 仓库中的文件，更新会更及时

test demo: (仅查看和体验新特性)

````markdown
# 0

:::table

@1
> [!tip] Tip in cue
> d
> dd
  
多行
```js
const a = 'd' // dd
```

@2
> [!warning]+ Warning callout
> Here is a bomb! 💣

Inline math: $E = mc^{2}$

$$\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}$$

@1 > 单行

@2 
```mermaid
graph LR
A --> B --> C
```

dd

- 1
  - 2
  - 4
- 5

:::

# 0

[markmap]

## 第一章

第一章简介

## 第二章

### 第一节

第二章第一节内容

### 第二节

第二章第二节内容

- list1
  - list1.1
  - list1.2
- list2

第二章第二节内容2

# 0

[table]

## 第一章

第一章简介

## 第二章

### 第一节

第二章第一节内容

### 第二节

第二章第二节内容

- list1
  - list1.1
  - list1.2
- list2

第二章第二节内容2
````

## 3.4.11 (2026-06-04)

- feat
  - 新增 `mdit2list` 处理器
    (与 `title2list` 类似，以后所有 list 选择器能做的事，mdit 处理器都能做了)
  - 新增一些 `mdit` 相关的别名
- fix
  - `title2data` 处理器中，当一个标题后面紧接着的正文是代码块时，标题项会误连代码块
- enhance
  - code: 优化了 ts 别名
  - code: 去除了一些残留依赖
  - docs: 一些修改

## 3.4.9 (2026-05-16)

- enhance
  - min 版本再简化，尺寸再压缩
  - optimize obsidian review score
- fix
  - Obsidian 中实时模式无法渲染的问题 (eedf847ce263adc32eaad51b80c7ad132a69b2cb cause)

## 3.4.8 (2026-05-16)

- chore
  - optimize obsidian review score
  - 修复 core 模块抽离后，自动审查找不到 core 模块类型的问题

## 3.4.5 (2026-05-14)

- fix
  - mdit 选择器会在文档第一行中失效
- docs
  - 一些文档校正
  - 测试使用 obsidian-web 提供在线 obsidian，帮助更好地阅读和查看文档，
    尝鲜体验: http://obsidian.night07.com/ (由于免费 CF 的大小限制，此处不支持图片)
- 重构
  - 别名系统，支持 pro 版别名
  - 重构mdit模块，严格分离 node 版资源
  - 将 i18n 模块从 obsidian 中移动到 core 模块

## 3.4.3 (2026-02-09)

(不包含上一正式版到这版本之间的 beta 版更新日志，如需了解更多更新内容，可自主查看)

- feat
  - 支持自定义 `[]` 头正则
  - 新增脚本子项目，新增一些命令:
    - 快速生成临时文件以方便导出带 AnyBlock 渲染的 PDF
    - 刷新视图
    - 去除 AnyBlock 头部标识
  - 工具栏添加: wider 按钮
- enhance
  - 一些代码优化
  - 避免 mermaid 样式的全局污染
- fix
  - 默认避免了与 dataview 的行内属性 `[::]` 的冲突
  - 别名设置保存失败
  - 在非 obsidian 环境中 fold 处理器失效
- pro
  - 设置面板相关设置
- refactor / chore
  - 重构了 markdown-it vuepress 插件等环境中，jsdom 的使用，允许仅使用时注入虚拟浏览器环境，避免环境污染
  - 重构了 CodeMirror 程序文件的结构，新增 CodeMirror2 子项目
  - 重命名了 ABReg 文件 (有 fork 魔改的请注意)，以及添加了 ABCSetting 中多平台差异化 api 的集中管理
  - 新增 remark 插件版本，增强了通用性。创建了 Quartz4 和 Docusaurus 使用 AnyBlock 的 Demo

## 3.4.1-beta3 (2025-12-24)

- feat
  - 新的可展开工具栏、工具栏添加 "复制功能"
  - *Vuepress* 版本支持客户端渲染 (默认服务端渲染)
  - 新增 *remark* 版本 (目前仅测试应用于 Quartz 框架)
- fix
  - 状态栏 refresh 按钮弹出文本提示的位置优化 @Moy

## 3.4.1-beta2 (~~2025-11-27~~ 2025-12-01)

- 功能
  - 添加上下文菜单 (这部分功能已转移给同作者的 [AnyMenu](https://github.com/any-menu/any-menu/) 插件)
  - 状态栏添加: 强制刷新按钮
  - `listdata2task` 处理器、`task2` 别名系统
  - echarts 类别的多个处理器，需要配合同作者的 [Charts](https://github.com/any-block/obsidian-charts) 插件使用
    - echarts树图 `list2echarts_tree` 及其多个分支 (方向、径向、折线)
    - echarts旭日图 `list2echarts_sunburst`
    - echarts甘特图 `list2echarts_gantt`
  - anyblock块tooltip添加更多按钮、复制按钮
- 增强
  - min版本尺寸异常，进一步压缩 min 版和 pro 版体积
  - 使用标签页美化设置面板
  - pro版: 显示有效期、使用双许可证策略
  - markdown-it 选择器在阅读模式下得到更好的支持
  - 完善了阅读模式的重渲染模式时机
- 修复
  - dir处理器的折叠存在问题: 祖先折叠应该着影响直系儿子而非所有后代
  - anyblock 的 markdown-it 版本，在最新版本的 vuepress 中存在异常
  - 联动: 提升了在 thino 中使用的体验
- 文档
  - 新增: 表格宽度、timeline、样式说明2、anymenu联动说明，时序图、echarts、echarts插件联动说明 等内容 (未完全完成)

## 3.4.0-beta (2025-09-05)

- 功能
  - app版本的codemirror版本完成！
  - 允许在app版本的codemirror版本中体验pro版功能！
  - 可视化编辑相关 (Pro版) #80
    - 部分效果演示： https://github.com/any-block/any-block/discussions/189
    - 重构：为处理器提供可视化编辑所需要的可选的更多的上下文
    - 可视化编辑计划第一期：callout、exTable (半成品)、col、tabs
    - (doing) 右键菜单
- 增强
  - FAQ 处理器语法泛化
  - debug模式下显示块id，便于调试和检查更新频率
  - 文档
    - 部分文档易误解部分的修正
    - 重构在线演示中的demo构建逻辑，添加更多的demo，并使后续demo易于扩展
    - 首页文档图片全部更新为效果和源码并存
- 修复
  - 修复 data2list 的缩进数异常，以修复 title2list 的缩进数异常
  - 部分资源 (定时任务) 没有随着关闭插件而卸载
  - list2listdata 时缩进缺失 #191
  - 当修改anyblock相关内容后，阅读模式没有强制渲染 (上上版本的一个修复引起的bug)
- 重构
  - 重写重构处理器上下文，为Pro版准备接口（详见可视化编辑部分）
  - 重写新版选择器，新版的适用于CodeMirror通用环境的选择器模块
  - 完善了多视窗时（如左实时模式，右阅读模式）时的显示逻辑
  - 依赖
    - 整体更新了一遍依赖
    - 完成 “可编辑块” 模块项目
    - 完成 “Cm” 模块项目：重写和扩展选择器，支持callout选择器 (in non-obsidian)
    - 完成 “Pro” 模块项目：重写部分处理器为可视化编辑的版本

> [!warning]
> Pro版使用了不同的依赖，体积稍微上升，且目前处于beta阶段，稳定性需要一定时间的测试
> 像 [min版本](https://github.com/any-block/obsidian-any-block-min) 一样，也是一个独立的版本
> Pro版仅新增可视化编辑相关的东西，其余功能和语法将会与非Pro版保持一致，以获取最大的通用性

## 3.3.2 patch4 (2025-08-02)

- Feat
  - 新增 `strictTable` 处理器，用于配合表格转置使用
  - 在线演示页面添加 codemirror 在线 (半成品，等下版本完成)
- Enhance
  - 重构了一些代码写法和换用ob api (接受了一次obsidian的二次代码审查)
  - 重构了表格相关的处理器，封装复用部分代码 `TableMap`
- Fix
  - 最小自动刷新频率 `1000 -> 500ms`
  - markmap 带公式则渲染存在问题 #177
  - 笔记自己引用自己的部分段落时，可能存在无限刷新 #171
  - activityDiagram 处理器使用 `match` 关键字代替 `switch` 关键字则存在问题 #168
  - 代码块选择器被嵌套使用时，未能正确处理空格前缀
  - 移动端编辑按钮优化 #183 (显示尺寸似乎被移动端限制了，但实际可点击区域设置回正常了)
- Docs
  - 更好地支持多语言
  - 合并表格、一些链接的修复、文档主页美化

## 3.3.1 (2025-07-05)

- 破坏性修改
  - 处理器列表命令 `info` 与 `callout info` 冲突，更名为 `info_converter`
  - 横向滚动正则优化：`/^scroll(\((\d+)\))?(T)?$/` -> `/^scroll(X)?(\((\d+)\))?$/`
- 功能
  - 使用新处理器 mdit2code 解决 markdown-it-container 嵌套问题的案例
- 增强
  - mdit2code 会处理 @ 符为 h1
  - 不再使用markdown方式渲染 dir/dt 处理器的文件名 (因为 `01. 文件名` 这样的文件名会变成块元素: 列表)
- 修复
  - `listtable|fold` 的特殊组合失效 (上版本修改引起)
  - dir/dt 处理器的文件夹名后面有空格时，尾 `/` 无法被正常识别
  - `2table|width` 的组合，后者失效 (无法识别到ab转换过来的表格) #161
  - `callout __` 处理器的 `+-` 符识别存在问题
  - fix activityDiagram @J0HN50N133 
  - 上版本新增的刷新增强功能失效
- 样式
  - tabs 处理器的悬浮光标
- 重构
  - 重构了cm装饰集部分代码，**光标进出anyblock块时，减少了重渲染部分，提升了性能**
  - 优化了mermaid的依赖，减少了非min版的插件体积
  - 新的处理器组别: 代码文本类
  - 重构 app/markdown-it 版的 markdown-it-container 选择器
    - 使用黑白名单机制
    - 允许嵌套

---

上版本热修补丁 2025-05-11

- 修复: xQuote 处理器失效 #167
- 功能: 添加 callout xxx 处理器
- 功能: 添加 mdit2code 处理器

## 更多

更往前的更新日志详见: https://github.com/any-block/any-block/releases
