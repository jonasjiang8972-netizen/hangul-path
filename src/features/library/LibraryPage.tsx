import { useMemo, useState } from 'react';
import { items, itemFront, itemMeaning, itemSpeech, lessonOfItem, stages } from '../../content';
import type { Item, StageId } from '../../content/schema';
import { MASTERY_LABEL, type Mastery } from '../../domain/srs';
import { useMasteryMap } from '../../app/hooks';
import { Link } from 'react-router-dom';
import { Badge, Card, Empty, Ko, MASTERY_STYLE, Page, PlayButton, cx } from '../../shared/ui';

type Kind = 'word' | 'grammar' | 'hangul';
const KIND_LABEL: Record<Kind, string> = { word: '单词', grammar: '语法', hangul: '字母' };

export default function LibraryPage() {
  const mastery = useMasteryMap();
  const [kind, setKind] = useState<Kind>('word');
  const [stage, setStage] = useState<StageId | 'all'>('all');
  const [m, setM] = useState<Mastery | 'all'>('all');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i): i is Item => {
      if (i.kind !== kind) return false;
      if (stage !== 'all' && i.stage !== stage) return false;
      if (m !== 'all' && (mastery.get(i.id) ?? 'new') !== m) return false;
      if (!s) return true;
      const hay = [itemFront(i), itemMeaning(i), i.kind === 'word' ? (i.hanja ?? '') : ''].join(' ').toLowerCase();
      return hay.includes(s);
    });
  }, [kind, stage, m, q, mastery]);

  const select = 'rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600';

  return (
    <Page title="词库" actions={<Link to="/hanja" className="text-sm text-blue-600">汉字词根 →</Link>}>
      <p className="mb-4 text-sm text-slate-500">全部内容由站点内置，随课程自动解锁并进入复习。</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={cx('rounded-full px-4 py-1.5 ring-1', kind === k ? 'bg-blue-600 text-white ring-blue-600' : 'ring-slate-300 dark:ring-slate-600')}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索韩文、中文或汉字" className={cx(select, 'min-w-0 flex-1')} />
        <select value={stage} onChange={(e) => setStage(e.target.value as StageId | 'all')} className={select} aria-label="阶段">
          <option value="all">全部阶段</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} {s.name}
            </option>
          ))}
        </select>
        <select value={m} onChange={(e) => setM(e.target.value as Mastery | 'all')} className={select} aria-label="掌握度">
          <option value="all">全部掌握度</option>
          {(Object.keys(MASTERY_LABEL) as Mastery[]).map((k) => (
            <option key={k} value={k}>
              {MASTERY_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="mb-2 text-sm text-slate-500">共 {list.length} 条</div>
      {list.length === 0 ? (
        <Empty>没有符合条件的条目。</Empty>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((i) => {
              const ms = mastery.get(i.id) ?? 'new';
              return (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
                  <PlayButton text={itemSpeech(i)} size="sm" />
                  <Ko className="text-lg font-medium">{itemFront(i)}</Ko>
                  <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">
                    {itemMeaning(i)}
                    {i.kind === 'word' && i.hanja ? <span className="ml-2 text-sm text-slate-400">{i.hanja}</span> : null}
                  </span>
                  <span className="hidden text-xs text-slate-400 sm:inline">{lessonOfItem(i.id)?.id}</span>
                  <Badge className={MASTERY_STYLE[ms]}>{MASTERY_LABEL[ms]}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </Page>
  );
}
