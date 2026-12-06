# Changelog

本项目的所有重要变更都将记录在此文件中。

格式参考 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)，版本遵循语义化版本的原则；在尚未发布版本前，记录放在 `Unreleased` 下。

## [Unreleased]

### Added

- 初始化 CanaryLearning Foundation 项目结构与协作文档。
- 增加架构方向、产品愿景与开发规范，明确标记未实现方案。
- 增加 GitHub Issue 与 Pull Request 协作模板。
- 记录 Material 3 Expressive（M3E）整体 UI 规划方向，并新增 AI 编程负面约束与开发护栏。
- 新增 Recall Studio 短文本主动回忆 MVP 候选提案及 M3E Web 语义 token、组件与验收基础提案；均为 Proposed，未实现产品功能。
- 新增 Learning Hub 本地任务前端切片：可添加、完成、删除任务，首次使用显示真实空状态，任务存于浏览器 `localStorage`；不含账号、云同步、API、数据库或 AI 生成功能。
- 新增 Recall Studio 本地手动问答卡与主动回忆自评切片；卡片仅存于浏览器 `localStorage`，不含 AI 生成、账号或云同步。
- 新增 Mistake Book 本地错题本切片：手动记录、编辑、删除题目、自己的错误答案、正确答案、知识点与可选原因，可标记待复习/已复习；独立存于浏览器 `localStorage`，不含 AI 诊断或自动复习间隔。
- 为 `apps/web` 增加 React、TypeScript、Vite 开发与构建配置、Node.js 内置任务测试，以及对应的启动说明。
- 新增只读学习总览入口，汇总三个本地模块真实待处理项并链接到具体条目；提供真实空状态创建入口，并响应同页保存和同源标签页数据变化。
- 新增 Knowledge Space 本地纯文本笔记切片：手动新增、编辑、删除笔记，维护标签并按标题、正文或标签搜索/筛选；使用独立 `localStorage` key 并响应同源标签页变化，不含云同步、附件、知识图谱、自动关联或 AI 总结/生成。
- 为 Recall Studio 增加 Cloudflare Workers AI 短文本出题原型：用户主动提交资料后，可审阅带原文依据的题目草稿并逐题选择保存；Worker 校验模型输出，并按账号/项目 UTC 日限额计数。仅配置代码，未部署、未执行真实推理或远端迁移。
- 初始实现本地 JSON 备份恢复 schema v1：严格校验四类记录并先预览；默认按 ID 合并并保留本地记录，替换须二次确认；初版仅覆盖四个应用存储键。
- 新增 Podcast Studio 本地手动脚本切片：管理脚本项目与文本段落，支持排序、完整预览和剪贴板复制并明确显示复制失败；数据存于独立版本化 `localStorage` 键并支持同源跨标签同步，未实现资料转换或音频功能。
- 升级本地 JSON 备份为 schema v2，导出五类模块并包含 Podcast Studio 脚本与段落；严格向后兼容 schema v1。v1 合并/替换都逐字节保留现有 Podcast 键，v2 替换五类数据须二次确认；合并按项目和段落 ID 去重、冲突保留本地项。校验、预览、快照检测、统一五键写入与尽力回滚均覆盖五个白名单键，并记录 localStorage 多键写入非原子的限制。

### Fixed

- 当任一模块显示本地读取警告时，阻止普通编辑覆写无法识别的原始数据，并在写入被阻止时显示可见说明。
