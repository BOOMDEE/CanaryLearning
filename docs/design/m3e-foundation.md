# Material 3 Expressive（M3E）Web 基础规范

> **状态：Proposed。**这是项目级 Web 设计基础提案，不代表已选定组件库或完成设计系统。`apps/web` 的首个 Learning Hub 切片已用页面级 CSS 映射部分色彩、排版、形状与减少动态效果约定；它不是完整 token 系统，也不代表与 Material 官方组件或完整 M3E 实现等同。全局品牌色、字体资源、跨组件实现、精确数值和深色主题仍须验证。

## 设计方向

CanaryLearning 的界面应灵动、友好而克制。表达性用于帮助学习者看清当前任务、重要内容和状态变化，不是装饰目的本身。优先通过清楚的内容层级、适度的尺寸与形状变化、可读排版和有意义的交互反馈体现 M3E；避免把每个页面做成同一种仪表盘或一排排卡片。

Material 官方将 M3 Expressive 描述为 Material 3 的演进，而非新一代系统；其公开设计维度涉及组件、色彩、排版、形状和基于物理弹簧的动效。项目采用的是设计方向，不意味着要依赖某一 Material Web 实现。具体 Web 可用性与实现能力应在选型时复核。

## Proposed 语义设计 tokens

以下是项目级命名建议。它们不是 Material 的官方 CSS 变量，也不应在应用代码尚不存在时被视为已落地。

### 色彩角色

| 角色 | 计划用途 | 当前决定 |
| --- | --- | --- |
| `color.primary` / `on-primary` | 首要行动及其可读前景 | 色相与数值 TBD |
| `color.primary-container` / `on-primary-container` | 有明确重点的相关内容区域 | 色相与数值 TBD |
| `color.secondary` / `on-secondary` | 次级强调、较低优先级操作 | TBD |
| `color.tertiary` / `on-tertiary` | 少量区分或个性化强调 | TBD；避免与主色争夺注意力 |
| `color.surface` / `on-surface` | 页面与主要阅读表面 | 推荐中性基底；具体色值 TBD |
| `color.surface-container-low` / `surface-container` / `surface-container-high` | 区分真实层级，不靠卡片套卡片 | 色值 TBD；只在层级需要时使用 |
| `color.outline` / `outline-variant` | 输入边界、必要分隔与弱边界 | 对比度和用途待原型校验 |
| `color.error` / `on-error` | 失败、删除或需要注意的错误状态 | 语义色 TBD |
| 项目扩展：`color.success`、`color.warning` | 成功与需留意状态 | 非 M3 基础角色；须保证不只靠颜色传意 |

建议方向是中性、柔和的阅读底色，配合少量有层次的强调色；是否采用与 Canary 名称呼应的暖黄/金色作为品牌强调仍为 **TBD**。无论选何色，都需同时验证文字/图标对比、浅色与深色方案，以及色觉差异下的状态辨识。当前不锁定十六进制色值、不启用壁纸取色或动态配色，也不宣称已达成对比度标准。

### 排版角色

| 角色 | 建议范围（CSS px） | 使用方式 |
| --- | ---: | --- |
| `type.display` | 36–48 | 极少量的欢迎/聚焦时刻；不用于普通表单与长内容 |
| `type.headline-page` | 28–36 | 页面标题，窄屏时允许自然缩放 |
| `type.headline-section` | 20–24 | 主要内容区标题 |
| `type.title` | 16–20 | 条目、问题、对话等局部标题 |
| `type.body` | 16 | 阅读与输入的默认正文 |
| `type.body-compact` | 14 | 紧凑但仍需可读的辅助说明 |
| `type.label` | 14–16 | 表单标签、按钮和控件文字 |
| `type.annotation` | 12–13 | 少量非关键注释；不用于重要信息或长篇正文 |

这些是项目提案值，不是 M3 的逐项映射。中文优先使用系统无衬线字体栈，不为视觉效果强制下载未经评估的字体；保持清晰的字重与行高。身体文本建议行高约 1.5，标题可更紧凑；实际字形、中文断行、放大和窄屏表现须用原型验证。Material 官方文档列出 M3 的五类文字角色，并在 Expressive 更新中加入强调样式；其当前 Typography 指南将 Web Expressive 标记为 unavailable，因此 Web 项目应使用语义化 CSS 角色映射，不宣称与平台原生样式完全一致。

### 间距与布局

建议以 4px 为基础步长，常用间距别名为 `space.1=4`、`space.2=8`、`space.3=12`、`space.4=16`、`space.6=24`、`space.8=32`、`space.10=40`、`space.12=48`（单位均为 CSS px）。这是项目建议刻度，具体断点、页面边距、内容宽度和密度模式仍为 **TBD**。

信息按阅读顺序分组。留白应服务于理解，不用无意义统计、装饰块或大面积空白填充首屏；长文本保持易读行宽。响应式布局应从窄屏开始验证，不允许重要操作被挤出视口或出现意外横向滚动。

### 形状、边界与层级

项目可采用一组有区分的圆角别名，而不是把所有元素胶囊化：`shape.control=8px`、`shape.container=12–16px`、`shape.emphasis=20–28px`；`shape.full` 仅用于确实需要圆形的头像、状态指示或小型圆形控件。以上是 Web 建议映射，不是平台要求。Material 官方 M3E 形状指南提供更多形状与圆角选项，同时提醒抽象形状应有理由、形状本身不应被误当成语义。

默认以排版、间距和轻量边界组织内容；阴影仅在弹层等真实层级关系需要时使用。卡片不是默认容器，禁止无信息层级的卡片套卡片。少量不对称或形状对比可用于突出关键任务，但不可损害内容扫描和点击识别。

### 动效角色

| token 角色 | 可用场景 | 状态 |
| --- | --- | --- |
| `motion.spatial.fast/default/slow` | 导航、展开/收起、元素位置或尺寸变化 | 实现方式与数值 TBD |
| `motion.effects.fast/default/slow` | 颜色、透明度或轻量状态过渡 | 实现方式与数值 TBD |
| `motion.scheme.standard` | 通用与工具性流程 | 建议作为默认候选 |
| `motion.scheme.expressive` | 少量有意义的完成反馈或重点互动 | 仅在验证不干扰学习后启用 |

M3 官方的 Expressive 动效采用空间与效果弹簧角色，但并非每个 Web 组件都已具备同等实现。项目只在动效能解释状态变化、空间关系或操作反馈时使用；不得自动播放声音、持续动背景或让动效拖延正常操作。必须尊重 `prefers-reduced-motion`，并提供不依赖动效的信息表达。

## 首个学习闭环的组件候选

以下只是针对[首个学习闭环提案](../product/mvp-learning-flow.md)的概念组件，不代表已确定组件库或已有实现：

- **学习应用框架与导航：**只链接已存在的真实区域；窄屏导航方式待原型验证。
- **资料输入区：**明确标签、材料范围、输入说明及错误状态。
- **题目草稿项：**区分问题、参考答案和原文依据，提供明确的编辑/移除操作。
- **回忆练习视图：**突出当前问题、答题区域和进度；答案默认隐藏，避免多个同级主操作。
- **来源与反馈区：**呈现原文依据、AI 生成标识及用户自评控制。
- **状态组件：**为加载、空输入、生成失败、无可靠依据、完成和可恢复场景提供真实反馈。

任何被表现为可点击的控件都必须有实际动作、键盘操作和焦点状态；图标保持单一视觉系统并配合必要文字或无障碍名称，不使用 Emoji 代替功能图标。

## 可访问性与验收

后续每个真实页面至少检查：正常缩放与 200% 放大、窄屏布局、正文可读与对比、键盘顺序和可见焦点、表单标签及错误关联、屏幕阅读器可辨识名称、非颜色状态提示、减少动态效果偏好，以及所有按钮/链接是否可实际使用。验收还应检查文字无截断重叠、没有装饰性假数据、没有无意义嵌套卡片、常规正文没有被缩小以塞进布局。

## 不在本提案中决定

精确品牌色及暗色模式、最终字体、breakpoints、组件库（包括是否采用 Tailwind 或 shadcn/ui）、图标库、精确动效值、主题切换与用户个性化、各组件的正式无障碍测试目标均为 **TBD**。`apps/web` 当前 CSS 是单页切片的局部映射；扩展 UI 前仍应通过原型验证关键视觉选择，再决定是否沉淀为跨页面 token 与组件实现。

## 参考资料

- [Material 3 Expressive 官方介绍](https://m3.material.io/blog/building-with-m3-expressive)：说明 M3E 是 Material 3 的演进，以及组件、色彩、形状、排版和动效更新。
- [Material 3 Color System](https://m3.material.io/styles/color/overview)：语义色角色、明暗主题与颜色关系。
- [Material 3 Shape](https://m3.material.io/styles/shape)：M3E 形状库、圆角和有目的地使用形状的原则。
- [Material 3 Typography](https://m3.material.io/styles/typography/overview)：文字角色与强调样式；当前指南标注 Web Expressive 不可用。
- [Material 3 Motion Physics System](https://m3.material.io/styles/motion/overview)：空间/效果弹簧角色及不同速度档。
