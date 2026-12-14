/**
 * 内容校验：结构（Zod）、引用完整性、发音规则例子与 es-hangul 标准发音是否一致。
 * 有 error 时以非零状态退出，CI 与 `npm run build` 会因此失败。
 */
import { standardizePronunciation } from 'es-hangul';
import { ContentBundle, checkContent, type ContentIssue } from '../src/content/schema';
import { loadRawContent } from './load-content';
import { countChars, colloquialEndings } from '../src/domain/writing';

const parsed = ContentBundle.safeParse(loadRawContent());
if (!parsed.success) {
  console.error('内容结构错误：');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const bundle = parsed.data;
const issues: ContentIssue[] = checkContent(bundle);

for (const item of bundle.items) {
  if (item.kind !== 'rule') continue;
  for (const ex of item.examples) {
    const std = standardizePronunciation(ex.written);
    if (std !== ex.spoken) {
      issues.push({ level: 'warn', message: `规则 ${item.id} 例子 ${ex.written}：写的是 [${ex.spoken}]，es-hangul 给出 [${std}]` });
    }
  }
}

for (const w of bundle.writing) {
  const n = countChars(w.model);
  if ((w.minChars && n < w.minChars) || (w.maxChars && n > w.maxChars)) {
    issues.push({ level: 'error', message: `写作范文 ${w.id} 字数 ${n}，要求 ${w.minChars}–${w.maxChars}` });
  }
  if (w.type >= 53 && colloquialEndings(w.model).length) {
    issues.push({ level: 'error', message: `写作范文 ${w.id} 含口语体：${colloquialEndings(w.model).join('、')}` });
  }
}

const errors = issues.filter((i) => i.level === 'error');
const warns = issues.filter((i) => i.level === 'warn');
for (const w of warns) console.warn(`警告  ${w.message}`);
for (const e of errors) console.error(`错误  ${e.message}`);

const count = (kind: string) => bundle.items.filter((i) => i.kind === kind).length;
console.log(
  `内容校验：${bundle.lessons.length} 课，${count('word')} 词，${count('grammar')} 个语法点，` +
    `${count('hangul')} 个字母/收音，${count('rule')} 条发音规则，${bundle.passages.length} 篇阅读/听力，` +
    `${bundle.writing.length} 道写作题，${bundle.exams.length} 套模考；${errors.length} 个错误，${warns.length} 个警告`,
);
if (errors.length) process.exit(1);
