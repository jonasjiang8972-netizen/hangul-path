# 韩语学习站 Hangul Path

从零基础到 TOPIK II 6 级的个人韩语学习 Web 应用。纯前端 PWA，可离线使用，学习数据保存在浏览器本地；部署为静态站点即可。

## 功能（当前版本：MVP）

- **今日学习**：自动安排“先复习到期卡片，再学新课”，复习积压过多时暂停新课；连续打卡天数
- **学习路线**：L0–L7 共 8 个阶段（TOPIK I 1–2 级、TOPIK II 3–6 级），课程按顺序解锁
- **字母学习器**：40 个字母按发音部位着色、收音 7 个代表音、音节拼合器（实时显示罗马音与标准读音）
- **发音规则**：连音、紧音化、鼻音化、送气化、流音化、腭化，附例词与实际读音
- **课程**：课文 → 生词 → 语法 → 练习 → 小测（≥ 80% 通过），完成后条目自动加入复习
- **复习**：FSRS 间隔重复（[ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)），四档评分，按钮显示下次间隔；键盘快捷键
- **题型**：听音选择、韩→中、中→韩、拼写（也可用英文键盘按韩文键位输入，自动转换）、语法填空
- **错题本**：自动收集，连续答对 3 次移出；错题重练
- **词库**：全部内容内置，只读浏览、搜索、按阶段/掌握度筛选
- **我的**：学习统计、12 周热力图、保持率、设置（目标保持率、语速等）、导出/导入备份

已内置内容：L0 字母 5 课、L1 生存韩语 8 课（80 词、13 个语法点）。L2–L7 的内容按“比学习进度超前一个阶段”的节奏分批加入。

## 本地开发

需要 Node.js 22+。

```bash
npm install
npm run dev        # 开发服务器 http://localhost:5173
npm test           # 单元测试
npm run typecheck  # 类型检查
npm run validate   # 校验 content/ 下的课程内容
npm run build      # 校验内容并构建到 dist/
```

## 目录结构

```text
content/            课程内容（JSON），构建时打包
  stages.json       L0–L7 阶段定义
  hangul.json       字母与收音
  rules.json        发音规则
  words/ grammar/ lessons/   按阶段拆分
scripts/
  validate-content.ts   结构、引用完整性、发音规则例子校验
  gen-audio.ts          用 Google Cloud TTS 批量生成音频（可选）
src/
  app/              路由、布局、公共 hooks
  features/         页面：today / path / hangul / lesson / review / library / me
  domain/           纯逻辑：srs（FSRS）、quiz（出题判分）、hangul（拼合与发音）、progress
  data/             Dexie（IndexedDB）表、仓储函数、备份导入导出
  shared/           UI 组件、发音
tests/              Vitest 单元测试
```

## 添加内容

1. 在 `content/words/L2.json`、`content/grammar/L2.json` 中按现有格式添加条目（ID 形如 `w-L2-001`、`g-L2-01`）
2. 在 `content/lessons/L2.json` 中添加课程并引用这些 ID
3. 运行 `npm run validate`，修复报出的错误

内容 ID 一经发布不要修改，否则已有的复习记录会失效。

## 发音

默认使用浏览器自带的韩语语音合成（各系统音质不同，iOS/macOS 与 Chrome 较好）。如需统一的高质量发音：

```bash
GOOGLE_TTS_API_KEY=你的Key npm run gen-audio
```

会把音频写入 `public/audio/` 并生成 `manifest.json`，前端自动优先使用。

## 部署

构建产物是纯静态文件（`dist/`），任何静态托管都可以。

**Cloudflare Pages（推荐）**：

1. 首次创建项目：`npx wrangler pages project create hangul-path`
2. 在 GitHub 仓库 Settings → Secrets 中添加 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`
3. 之后每次推送到 `main`，GitHub Actions 会自动测试、构建并部署
4. 在 Cloudflare Pages 中绑定自己的域名

`public/_redirects` 已配置单页应用的路由回退。

**自有服务器（Nginx）**：把 `dist/` 放到站点目录，并配置 `try_files $uri /index.html;`。

## 数据与隐私

学习记录只保存在当前浏览器的 IndexedDB 中，不上传任何服务器。请定期在“我的 → 导出备份”保存一份 JSON。

## 路线图

- [x] M1–M4：骨架、字母、课程与复习、PWA 离线
- [ ] M5：出关测、TOPIK I 模考、跟读录音；L2–L3 内容
- [ ] M6：分级阅读/听力、写作训练与 AI 批改（Cloudflare Worker）、TOPIK II 模考；L4 内容
- [ ] M7：L5–L7 内容、汉字词与高级表达、多设备同步

## 许可

代码以 MIT 许可发布。
