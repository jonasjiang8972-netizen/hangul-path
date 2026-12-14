# 韩语学习站 Hangul Path

从零基础到 TOPIK II 6 级的个人韩语学习 Web 应用。纯前端 PWA，可离线使用，学习数据保存在浏览器本地；部署为静态站点即可。

## 功能

**学习主线**
- **今日学习**：先复习到期卡片，再学新课；复习积压过多时暂停新课；某阶段课程学完会提示去出关
- **学习路线**：L0–L7 共 8 个阶段（TOPIK I 1–2 级、TOPIK II 3–6 级），课程按顺序解锁，跨阶段需要出关
- **出关测**：L0/L1 为综合测验（≥ 90% / ≥ 80%）；L2–L7 以模考成绩判定（TOPIK I 80/140 分，TOPIK II 120/150/190 分，L7 需连续 3 次 ≥ 230 分）
- **课程**：对话课与文章课；课文 → 生词 → 语法 → 练习 → 小测（≥ 80% 通过），完成后条目自动加入复习；课文可播放全文、逐句跟读
- **复习**：FSRS 间隔重复，四档评分并显示下次间隔；L2 起单词增加中→韩产出卡
- **错题本**：自动收集，连续答对 3 次移出

**技能训练**
- **字母学习器与发音规则**：字母按发音部位着色、音节拼合器、6 条音变规则
- **分级阅读**：L2–L7 短文，TOPIK 阅读题型；点任意词查内置词典释义（自动还原助词与活用形）
- **分级听力**：对话、采访、演讲、讲座，先听后答，再看原文逐句跟读
- **跟读录音**：录下自己的发音与原音对比；浏览器支持时可用语音识别打分
- **写作训练**：TOPIK II 51–54 题，字数统计、口语体检测、范文与评分要点；配置后端后 AI 按内容/结构/语言批改并逐句修改
- **TOPIK 模考**：TOPIK I / II 缩减版模考，计时作答、听力限播 2 次、自动判分、写作 AI 估分或自评，预测等级
- **汉字词根**：按汉字串联词汇（如 學 → 학생），发挥中文母语优势
- **AI 陪练**：按所选阶段的词汇语法进行情景对话，自动纠错并附中文翻译

**数据**
- 全部内容内置，学习者无需自行添加词汇
- 学习记录保存在浏览器 IndexedDB；JSON 备份导出导入
- 可选多设备同步（状态类后写者胜、日志类去重追加）

已内置内容：每个阶段都有样例课程（共 25 课、194 词、47 个语法点），L2–L7 每阶段各有阅读和听力，4 道写作题，TOPIK I、TOPIK II 模考各 1 套。其余内容按“比学习进度超前一个阶段”的节奏分批加入。

## 本地开发

需要 Node.js 22+。

```bash
npm install
npm run dev        # 开发服务器 http://localhost:5173
npm test           # 单元测试
npm run typecheck  # 类型检查
npm run validate   # 校验 content/ 下的课程内容
npm run build      # 校验内容并构建到 dist/
npm run server     # 启动本地服务（网站 + API + 本地数据库）
npm run start      # = build + server
```

## 目录结构

```text
content/            课程内容（JSON），构建时打包
  stages.json       L0–L7 阶段定义
  hangul.json       字母与收音
  rules.json        发音规则
  words/ grammar/ lessons/   按阶段拆分
  passages/         分级阅读与听力
  exams/            TOPIK 模考
  writing.json      写作题
scripts/
  validate-content.ts   结构、引用完整性、发音规则例子、范文字数与文体校验
  gen-audio.ts          用 Google Cloud TTS 批量生成音频（可选）
src/
  app/              路由、布局、公共 hooks
  features/         页面：today / path / hangul / lesson / review / library / gate / exam /
                    passage / writing / hanja / chat / me
  domain/           纯逻辑：srs（FSRS）、quiz、exam（计分与出关）、lookup（点词查词）、
                    hangul（拼合、发音、相似度）、writing、hanja、progress
  data/             Dexie（IndexedDB）表、仓储函数、备份、后端客户端、同步
backend/            后端共用：API 路由、鉴权、AI 调用、同步规则、数据库表结构（schema.sql）
server/             本地一体化服务：静态网站 + API + 本地 SQLite（npm run server）
worker/             同一套 API 的 Cloudflare Workers + D1 版本（可选）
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

## 本地服务与数据库（可选：多设备同步、AI 批改、AI 陪练）

不需要任何云服务。`server/` 是一个本地一体化服务：**网站 + API + 本地 SQLite 数据库**在一个 Node 进程里运行，数据库就是一个文件（默认 `data/hangul-path.db`），使用 Node 内置的 SQLite，无需另外安装数据库。

```bash
cp .env.example .env      # 填写 APP_TOKEN（必填）和 ANTHROPIC_API_KEY（可选）
npm run start             # 构建前端并启动，打开 http://127.0.0.1:8787
```

之后在网站“我的 → 后端服务”里填入同一个 APP_TOKEN（地址留空），点“测试连接”，再点“立即同步”。

- **只在本机用**：保持 `HOST=127.0.0.1`。
- **手机等同一局域网设备也要用**：把 `HOST` 改为 `0.0.0.0`，手机浏览器打开 `http://电脑的局域网IP:8787`；不在同一网络时，需要把服务部署到自己的服务器上，并配置 HTTPS（PWA 离线和麦克风录音要求 HTTPS）。
- **备份**：停止服务后复制 `data/hangul-path.db` 即可；网站里的“导出备份”仍然可用。
- **不配置 `ANTHROPIC_API_KEY`** 时同步照常可用，写作改为对照范文自评；配置后 Key 只保存在本机 `.env` 中，前端不会接触到。
- 同步规则：卡片、课程进度等按“后写者胜”合并；复习日志、作答、模考、作文去重追加；学习日计数取最大值；错题本的删除不会同步。

`worker/` 是同一套 API 的 Cloudflare Workers + D1 版本，只有想部署到 Cloudflare 时才需要，日常使用可以忽略。

## 数据与隐私

学习记录默认只保存在当前浏览器的 IndexedDB 中。只有在你启动了本地服务并填写令牌后，才会同步到你自己电脑上的 SQLite 文件；配置了 Anthropic API Key 时，作文和对话内容会发送给 Claude API 处理。请定期在“我的 → 导出备份”保存一份 JSON。

## 路线图

- [x] M1–M4：骨架、字母、课程与复习、PWA 离线
- [x] M5：出关测、TOPIK I 模考、跟读录音与识别打分
- [x] M6：分级阅读/听力、写作训练与 AI 批改（Worker）、TOPIK II 模考
- [x] M7：汉字词根、AI 陪练、多设备同步
- [ ] 内容：按阶段补齐 L1–L7 课程、词汇（约 10,000）、阅读、听力、写作题与模考

## 许可

代码以 MIT 许可发布。
