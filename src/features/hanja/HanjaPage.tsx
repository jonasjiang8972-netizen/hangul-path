import { useMemo, useState } from 'react';
import { items } from '../../content';
import type { WordItem } from '../../content/schema';
import { hanjaIndex } from '../../domain/hanja';
import { MASTERY_LABEL } from '../../domain/srs';
import { useMasteryMap } from '../../app/hooks';
import { Badge, Card, Ko, MASTERY_STYLE, Page, PlayButton, cx } from '../../shared/ui';

const words = items.filter((i): i is WordItem => i.kind === 'word');
const index = hanjaIndex(words);
const chars = [...index.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

export default function HanjaPage() {
  const mastery = useMasteryMap();
  const [sel, setSel] = useState<string>(chars[0]?.[0] ?? '');
  const [q, setQ] = useState('');
  const shown = useMemo(() => (q ? chars.filter(([c, ws]) => c.includes(q) || ws.some((w) => w.ko.includes(q) || w.zh.includes(q))) : chars), [q]);
  const list = index.get(sel) ?? [];

  return (
    <Page title="汉字词根">
      <p className="mb-4 text-slate-600 dark:text-slate-300">
        韩语中大量词汇来自汉字。中文母语者认出词根，就能举一反三：例如 學（학）出现在 학생、학교 里。点一个汉字，看看内置词库中有哪些词用到它。
      </p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜索汉字、韩文或中文"
        className="mb-3 w-full rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600"
      />
      <div className="mb-5 flex flex-wrap gap-1.5">
        {shown.map(([c, ws]) => (
          <button
            key={c}
            type="button"
            onClick={() => setSel(c)}
            className={cx('rounded-lg px-2.5 py-1 text-lg ring-1', sel === c ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:ring-slate-600')}
          >
            {c}
            <sup className="ml-0.5 text-xs opacity-70">{ws.length}</sup>
          </button>
        ))}
      </div>
      {sel && (
        <Card>
          <h2 className="mb-3 text-2xl font-bold">
            {sel} <span className="text-base font-normal text-slate-500">· {list.length} 个词</span>
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((w) => {
              const m = mastery.get(w.id) ?? 'new';
              return (
                <li key={w.id} className="flex items-center gap-3 py-2">
                  <PlayButton text={w.ko} size="sm" />
                  <Ko className="text-lg font-medium">{w.ko}</Ko>
                  <span className="text-slate-500">{w.hanja}</span>
                  <span className="min-w-0 flex-1 truncate">{w.zh}</span>
                  <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{w.stage}</Badge>
                  <Badge className={MASTERY_STYLE[m]}>{MASTERY_LABEL[m]}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </Page>
  );
}
