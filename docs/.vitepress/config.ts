import { defineConfig } from 'vitepress'

export default defineConfig({
  lang: 'zh-CN',
  title: 'CanaryLearning',
  description: '开放、轻量、以学习者为中心的 AI 学习系统项目文档。',
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    logo: '/logo.svg',
    siteTitle: 'CanaryLearning',
    nav: [
      { text: '首页', link: '/' },
      { text: '产品构想', link: '/product/vision' },
      { text: '架构方向', link: '/architecture/overview' },
      { text: '开发指南', link: '/development/standards' },
      { text: 'GitHub', link: 'https://github.com/BOOMDEE/CanaryLearning' },
    ],
    sidebar: {
      '/product/': [
        { text: '产品构想', items: [{ text: '愿景与范围', link: '/product/vision' }] },
      ],
      '/architecture/': [
        { text: '架构方向', items: [{ text: '初始架构方向', link: '/architecture/overview' }] },
      ],
      '/development/': [
        {
          text: '开发指南',
          items: [
            { text: '开发规范', link: '/development/standards' },
            { text: 'AI 开发护栏', link: '/development/ai-development-guardrails' },
            { text: '文档站开发与部署', link: '/development/docs-site' },
          ],
        },
      ],
    },
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/BOOMDEE/CanaryLearning' }],
    footer: {
      message: '当前为 Foundation 阶段，页面中的 Proposed / TBD 请以项目实际进展为准。',
      copyright: 'Copyright 2026 尹嘉骐 · Apache License 2.0',
    },
    outline: { level: [2, 3] },
    editLink: { pattern: 'https://github.com/BOOMDEE/CanaryLearning/edit/main/docs/:path' },
  },
})
