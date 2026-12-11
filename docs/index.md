---
layout: home
hero:
  name: CanaryLearning
  text: 轻松地学习，深刻地记住
  tagline: 面向所有学习者的开放式 AI 学习系统构想。
  image:
    src: /logo.svg
    alt: CanaryLearning
  actions:
    - theme: brand
      text: 了解产品构想
      link: /product/vision
    - theme: alt
      text: 阅读架构方向
      link: /architecture/overview
    - theme: alt
      text: 查看 GitHub
      link: https://github.com/BOOMDEE/CanaryLearning
features:
  - icon: 01
    title: 围绕学习过程
    details: 以理解、练习、回忆和反馈为核心，而不是简单堆叠 AI 工具。
  - icon: 02
    title: 用户掌握数据
    details: 长期目标是提供可理解、可携带的数据管理能力，并默认关注隐私。
  - icon: 03
    title: 能力可替换
    details: 规划清晰的模块边界与 Provider Adapter，保留多模型和可迁移部署空间。
---

## 项目状态

CanaryLearning 当前处于 **Early Development · Foundation** 阶段。仓库目前包含项目文档、协作规范和目录骨架，尚无可运行的应用、数据库、Worker 或 AI Agent 实现。

因此，本网站会明确区分：

- **已记录的方向**：来自仓库 README、产品文档和架构文档的愿景与原则。
- **Proposed**：计划评估的能力或技术路径，不代表已经实现。
- **TBD**：尚未做出的设计决策。

## 从这里开始

<div class="quick-links">
  <a href="/product/vision">产品愿景与模块构想</a>
  <a href="/architecture/overview">架构边界与技术方向</a>
  <a href="/development/standards">开发规范与协作约定</a>
  <a href="/development/ai-development-guardrails">AI 开发护栏</a>
</div>

## 当前没有安装或启动命令

仓库尚未配置应用运行时、包管理器、依赖、测试框架或开发服务器。此文档站本身是独立的 VitePress 项目；它不代表 CanaryLearning 应用已经可以安装、启动或部署。

若要参与项目，请先阅读仓库中的 [`CONTRIBUTING.md`](https://github.com/BOOMDEE/CanaryLearning/blob/main/CONTRIBUTING.md)、行为准则和安全说明。

<style>
.quick-links { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 20px 0 8px; }
.quick-links a { border: 1px solid var(--vp-c-divider); border-radius: 10px; padding: 14px 16px; color: var(--vp-c-brand-1); font-weight: 600; text-decoration: none; }
.quick-links a:hover { background: var(--vp-c-bg-soft); }
</style>
