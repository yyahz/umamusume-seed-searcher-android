# 闪耀优俊少女 · 种马搜索器 Android

许可证 · [MIT + NO CLAUDE（MITNC-1.0）](./LICENSE)

“种马搜索器”的独立 Android 轻量版。它在 App 内完成 B 站游戏登录，并提供针对手机屏幕设计的角色、因子和推荐结果界面。

当前版本为 `v0.1.57`。

本版本同步 PC v0.19.5，新增三周年支援卡 8 张、技能记录 2 条，共收录 356 张卡和 362 条技能记录。技能资料随 APK 打包，卡面和图标需要网络。

搜索金技能「抢占先机」可找到 SSR 都留岐凉花。切换到「下位白技能」可查看仅提供「初期能手」的 R 都留岐凉花等支援卡。搜索「倾尽全力的步伐」可找到 SSR 和 R 黄金巨匠。

## 功能

- 按角色、因子星级和优先级搜索并排序好友种马。
- 分别设置蓝、红、绿、白因子条件，以及家系和本体最低星级。
- 支持攻略技能清单智能识别、长篇连续 OCR 文本恢复、繁中名称转换、错漏字容错和精确标点消歧。
- 选择金技能时自动使用对应的下位白技能因子。
- 截至 2026-12-25，与 PC 版核对了 190 组金技能下位关系、1,097 条简繁名称对照和 734 条因子编号别名。逐项搜索和智能识别共用别名，金技能查询使用对应的下位白因子编号。基础目录实时读取，映射随 App 打包。
- 角色名、服装名和星级分行显示，每组加载 4 个角色。首次识别攻略文本时才建立索引。逐项选择时也可撤销清空操作。
- 所有候选均参与评分，结果页保留前 80 位的评分明细并显示总数。候选查询缓存在内存中最多保存 70 页，每页有效期为 5 分钟。
- 使用“角色 / 因子 / 结果 / 技能 / 设置”导航；顶部品牌信息仅在角色搜索入口显示，设置页提供版本更新与数据服务声明。
- 智能识别下方仍可继续手动选择；蓝、红因子直接完整显示，绿、白因子保留搜索和每批 8 项的翻页浏览。
- 手机端已选因子按高、中、低、必需标签切换，蓝、红、绿、白四类因子均可设为必需硬门槛；以双列小卡展示，点击小卡即可在底部面板修改星级和优先级。
- 因子编辑面板使用内嵌星级与优先级按钮，点外部空白自动保存，只保留删除操作。
- 智能识别预览采用双列小卡和每批 8 项的分页；白因子的已选区统一展示剧本、技能和比赛因子。
- 绿、白因子的具体可选项统一采用双列小卡和每批 8 项的分页。
- 结果页依次显示候选的全部蓝红因子、已选绿白因子和其余因子，并同时展示本体头像与两位父辈头像；搜索过程中显示真实查询进度与候选累计数。
- 支持触摸拖动颜色顺序，并保留上下按钮作为替代操作。
- 登录结束后的 B 站首页或客户端深链会自动返回工具箱并刷新登录状态。
- 自动避让状态栏、刘海区域、底部手势条和屏幕键盘，防止系统界面遮挡内容。
- Android 15 使用系统窗口避让模式，兼容 HyperOS 平板的强制无边框行为。
- 检测到新版后可在 App 内下载，经包名、版本与签名校验后交给 Android 系统安装器更新。
- 角色、已选因子及其星级只在本次 App 会话中保留：普通页面刷新不会丢失，彻底关闭 App 后自动清空；颜色顺序、搜索深度和候选过滤设置会长期保留。

因子与技能名称资料参考：[赛马娘WIKI_BWIKI](https://wiki.biligame.com/umamusume/)。

## 构建调试版

需要 JDK 17 或更高版本，以及包含 Android 35 平台和 Build Tools 35.0.0 的 Android SDK。

在 PowerShell 7 中运行：

```powershell
.\scripts\build-debug.ps1 -SdkRoot "C:\Android\Sdk"
```

生成的调试安装包位于：

```text
app/build/outputs/apk/debug/uma-seed-searcher-android-v0.1.57-debug.apk
```

如果本机已安装 Gradle 8.9，也可以运行：

```powershell
gradle assembleDebug
```

Gradle 生成的调试安装包位于 `app/build/outputs/apk/debug/app-debug.apk`。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `app/` | Android WebView 容器和移动端界面 |
| `scripts/build-debug.ps1` | 不依赖 Gradle 安装的本地调试构建脚本 |
| 根目录 JavaScript | 因子识别、搜索、评分和访问保护逻辑 |
| `icons/` | 注入界面使用的应用图标 |

构建时会把根目录中的共享 JavaScript 和图标复制进 APK，不在 Android assets 中维护第二份搜索逻辑。

## 隐私边界

- App 只申请联网和交由系统安装器更新 APK 所需的权限，不申请读取文件、相册、通讯录或定位权限。
- B 站登录发生在 B 站页面中，App 不提供读取、显示、导出或上传 Cookie 的接口。
- 角色、具体因子与星级保存在本机会话存储中；颜色顺序、搜索深度与过滤设置保存在本机长期存储中，均不会上传。
- B 站游戏及登录所需页面保留在 App 内，其他网站交给系统浏览器打开。
- SSL 证书异常时停止加载页面。

## 许可证

本仓库中由 yyahz 原创的代码和文档采用 [MIT + NO CLAUDE（MITNC-1.0）](./LICENSE)。第 2 条将 Anthropic、其关联方及代表其行事的人员等排除在授权范围外。根据第 2(c) 条，独立用户仍可为与 Anthropic 无关的自身目的使用 Claude 等工具。Anthropic 不因此获得保留这些内容或将其用于训练、评估等用途的权利。

本项目公开源码。由于许可限制特定主体，MITNC-1.0 不符合 [OSI 开源定义第 5 条](https://opensource.org/osd)。此前按 MIT 许可发布的副本（包括 [v0.1.57](https://github.com/yyahz/umamusume-seed-searcher-android/blob/v0.1.57/LICENSE)）继续适用原许可。游戏数据和第三方素材的权利归属见[第三方素材说明](./THIRD_PARTY_NOTICES.md)。

## 本地技能检索集成

“技能”是原有底部导航中的内嵌标签页，切换时保留搜索条件、页码和种马页面状态。每次选择新技能都会替换旧检索。○／◎ 合并检索，金技能和仅下位白技能分组显示，各自使用底部分页。卡片只预览少量技能，详情显示完整列表。

截至 2026-12-25，目录包含工具箱 2026-08-01 归档的 300 张卡和 BWIKI 增补的 56 张卡，已排除 6 张占位卡。R 佐岳鸣和 R 都留岐凉花的事件白技能按各自的卡片资料补齐，详见 [PC 版同步记录](https://github.com/yyahz/umamusume-seed-optimizer/blob/367aa5d8476a4ae3d3ded9cee79b578a30437afe/data-reference/hint-catalog-2026-12-25.json)。

点击搜索框旁的「筛选」可按稀有度和支援类型筛选。金技能和下位白技能各自保留页码，首次切换时才生成对应的卡片。只有一页时隐藏翻页按钮。

资源位于 `app/src/main/assets/hint-finder/`，采用独立 HTTPS 资源域 `appassets.androidplatform.net`，通过 Android Assets 响应，不需要本地服务器或线上站点。页面采用受限 iframe 与独立资源域隔离 DOM 和样式，只接受来自固定父页面的返回消息。使用原 WebView 的现有原生桥，不新增桥方法。`android.css` 统一为原 App 的圆角、间距和透明背景，共用底部导航；`embedded.js` 协调详情及候选列表的系统返回行为。

运行 `node scripts/sync-hint-finder.mjs` 可同步同级 `browser-extension` 维护目录。同步范围包括共享搜索模块、金白技能及繁简映射、技能检索代码、资料和回归测试。脚本先验证技能引用、实装日期和原始归档，再写入文件；写入失败时恢复旧文件。

安卓专用的 `content.js`、`mobile-ui.js`、`android.css` 和 `embedded.js` 独立保留。技能页先加载与 PC 共用的自适应布局 `desktop.css`，再用 `android.css` 调整触控尺寸和间距。数据说明中的数量和日期跟随目录元数据更新。`PROVENANCE.json` 记录来源版本和实际文件哈希，也可追溯 PC 尚未提交的资料。

Gradle 直接打包 assets。手工构建脚本使用 jar 写入嵌套资源，避免 Windows aapt2 的路径分隔符问题。手工脚本默认关闭应用和 WebView 调试，本地排查时可显式传入 `-EnableWebViewDebugging`。

发布沿用已有签名和 `-debug.apk` 文件名。发布时须同步 `downloads/uma-seed-searcher-android-latest.apk` 与 Release 附件，并校验签名与上一版一致。`.local` 中的私钥和测试材料不提交到仓库。

本地验证记录见 [技能页测试记录](docs/hint-finder-local-test.md)。

同步后运行全部回归测试（显式枚举文件以兼容 Node 22）：

```powershell
node scripts/sync-hint-finder.mjs
$tests = @(Get-ChildItem tests/*.test.* | Sort-Object Name | ForEach-Object FullName)
node --test @tests
```
