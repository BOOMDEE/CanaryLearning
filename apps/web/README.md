# CanaryLearning Web

当前 `apps/web` 提供五个可运行的本地功能切片，并以学习总览作为入口：

- **学习总览**：只读汇总三个模块当前真实的待处理项，点击条目定位到对应模块和记录；空状态提供真实创建入口。成功保存后立即刷新，也会响应同源其他标签页的数据变化；只展示手动状态，不推算到期时间。
- **Learning Hub**：手动添加、完成和删除学习任务。
- **Recall Studio**：手动创建问答卡，先回忆再对照，并自评为再练或已掌握。
- **Mistake Book · 错题本**：手动记录题目、自己的错误答案、正确答案和知识点，可选自记错误原因；支持编辑、删除，以及标记待复习或已复习。
- **Knowledge Space**：手动新增、编辑、删除纯文本笔记；可为笔记添加/编辑标签，并按标题、正文和标签搜索或筛选。
- **Podcast Studio**：手动新建/编辑/删除播客脚本项目，并在项目内手动添加、编辑、删除和排序文本段落；支持预览及复制完整脚本。内容由用户手动编写；教材/笔记转换、音频生成、播放、录音与转写尚未实现。脚本使用独立版本化键 `canarylearning.podcast-studio.projects.v1`。
- **本地 JSON 备份与恢复**：新下载的 JSON 使用 schema v2，包含五个模块；导入兼容旧 schema v1（只有 Learning Hub、Recall Studio、Mistake Book、Knowledge Space 四类）和 v2。v1 合并或替换都会保留现有 Podcast Studio 项目和段落；v2 合并按项目 ID 和段落 ID 去重，冲突时保留本地记录，替换含 Podcast Studio 在内的五类数据需二次确认。导入文件上限为 5 MiB；会严格校验文件与五个白名单键中的当前数据、展示预览，并在确认后统一写入。JSON 导入/导出操作在当前浏览器执行，不会自动上传。localStorage 多键写入非原子；写入失败时会尽力回滚，但浏览器/进程中断仍可能留下部分写入。

五项功能的业务数据以当前浏览器 `localStorage` 作为工作副本，首次打开时都是真实空状态。登录与云同步代码已接入 GitHub OAuth、Cloudflare Workers、D1 元数据和私有 R2 快照；登录后浏览器按 GitHub 数字 ID 分区，旧匿名数据不会自动并入账号。真实 OAuth、跨设备云同步需要维护者先配置专属 Cloudflare 资源、正式 HTTPS 域名和 secrets；当前仓库没有线上凭据或部署，不能把本地开发预览视为云功能验证。Knowledge Space 不提供附件、知识图谱、自动关联或 AI 总结/生成。Podcast Studio 不提供教材/笔记转换、音频生成、播放、录音或转写。错题本不安排自动复习间隔，错误原因由用户手动选择，不代表系统诊断。清除站点数据会移除该浏览器的本地记录；导出的 JSON 是用户可自行保存与保管的本地文件。

如果某个模块显示本地读取警告，该模块会阻止普通编辑写入以免覆盖无法识别的数据；当前没有内置修复工具。

## 开发

```sh
npm install
npm run dev
```

## 检查

```sh
npm test
npm run build
npm run preview
```

`npm test` 使用 Node.js 内置测试运行器，不需要单独安装测试框架。`npm run build` 会先进行严格 TypeScript 检查，再生成 Vite 构建产物；完成构建后可用 `npm run preview` 在本地预览该产物。
