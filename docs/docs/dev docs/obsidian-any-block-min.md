# obsidian-any-block-min

<!--
本文件同时是 obsidian-any-block-min 仓库的首页 README 源
（见 .github/scripts/prepare-mirror.mjs 里 MIRRORS.min.readme）。

镜像仓库会在开头自动加一段「本仓库是发布镜像 / core 不在仓库里 / 源码与构建在主仓库」的说明，
所以这里不要再写仓库定位、star 引导、issue 引导这类内容 —— 只写 min 版自身的东西。
-->

## Min version

- en
  - obsidian-any-block mini version. Remove some features and dependencies to reduce size and improve performance.
  - See [AnyBlock](https://github.com/any-block/any-block)'s introduction for details
  - Mainly deleted mermaid, plantuml, markmap related dependencies and try to ensure the function, in order to obtain memory and load speed improvement.
    For reference (v3.2.1), the size is 8.82MB -> 262KB, and the startup time is 424ms -> 30ms
- zh
  - AnyBlock 的迷你版。删除一些特性和依赖项以减小尺寸并提高性能
  - 详请见 [AnyBlock](https://github.com/any-block/any-block) 的介绍
  - 主要删除了mermaid、plantuml、markmap相关依赖并尽量保证功能，以获得内存和加载速度的提升。
    提升幅度参考 (v3.2.1): 尺寸 8.82MB -> 262KB, 启动时间 424ms -> 30ms / 159ms -> 5ms (视设备性能而定)

## How to use mermaid/plantuml/markmap in min version

虽然min版不再内置mermaid/plantuml/markmap包，但这仅意味着编辑体验有所下降，对应功能并不一定就完全用不了。

- 例如你可以安装 mindmap-nextgen 插件并配合使用：[精彩用例#mindmap-nextgen](https://lincdocs.github.io/AnyBlock/docs/zh/05.%20%E7%B2%BE%E5%BD%A9%E7%94%A8%E4%BE%8B.html#mindmap-nexgen)
- 例如你依然可以使用mermaid，只是对应的库由插件内置改为ob内置的版本。但这会有一些编辑上的不流程的影响 (误刷新问题)，但整体其实也不算太影响
- 例如你可以配合 mehrmaid 插件，来代替 mermaid，也行。参考: [精彩用例.html#mehrmaid](https://lincdocs.github.io/AnyBlock/docs/zh/05.%20%E7%B2%BE%E5%BD%A9%E7%94%A8%E4%BE%8B.html#mehrmaid)

(这部分的文档后续会补充更多)
