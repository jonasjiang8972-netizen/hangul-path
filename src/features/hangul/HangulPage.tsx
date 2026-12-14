import { useState } from 'react';
import { Link } from 'react-router-dom';
import { items } from '../../content';
import type { HangulItem } from '../../content/schema';
import { CHOSEONG, COMMON_JONGSEONG, JUNGSEONG, compose, pronounce, toRoman } from '../../domain/hangul';
import { speak, speakLines } from '../../shared/audio';
import { Card, Ko, Page, PlayButton, cx } from '../../shared/ui';

const letters = items.filter((i): i is HangulItem => i.kind === 'hangul');

const PLACE_STYLE: Record<string, string> = {
  牙音: 'ring-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:ring-rose-800',
  舌音: 'ring-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:ring-amber-800',
  唇音: 'ring-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:ring-emerald-800',
  齿音: 'ring-sky-300 bg-sky-50 dark:bg-sky-950/40 dark:ring-sky-800',
  喉音: 'ring-violet-300 bg-violet-50 dark:bg-violet-950/40 dark:ring-violet-800',
};

const CONFUSING_PAIRS: { label: string; items: string[] }[] = [
  { label: '松 / 送气 / 紧音', items: ['가', '카', '까'] },
  { label: 'ㄷ / ㅌ / ㄸ', items: ['다', '타', '따'] },
  { label: 'ㅂ / ㅍ / ㅃ', items: ['바', '파', '빠'] },
  { label: 'ㅈ / ㅊ / ㅉ', items: ['자', '차', '짜'] },
  { label: 'ㅅ / ㅆ', items: ['사', '싸'] },
  { label: '어 / 오', items: ['어', '오'] },
  { label: '으 / 우', items: ['으', '우'] },
  { label: '애 / 에', items: ['애', '에'] },
];

const SECTIONS: { title: string; groups: HangulItem['group'][]; note: string }[] = [
  { title: '基本元音（10）', groups: ['vowel-basic'], note: '点击字母听发音' },
  { title: '辅音（19）', groups: ['cons-plain', 'cons-aspirated', 'cons-tense'], note: '颜色表示发音部位：字形模仿发音器官的形状' },
  { title: '复合元音（11）', groups: ['vowel-compound'], note: '由基本元音组合而成' },
  { title: '收音的 7 个代表音', groups: ['batchim'], note: '写法很多，读音只有 7 种' },
];

function LetterTile({ item }: { item: HangulItem }) {
  return (
    <button
      type="button"
      onClick={() => void speak(item.sample)}
      className={cx(
        'flex min-h-24 flex-col items-center justify-center rounded-xl p-2 ring-1 transition hover:scale-[1.03]',
        item.place ? PLACE_STYLE[item.place] : 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-700',
      )}
      title={item.tip}
    >
      <Ko className={cx('font-semibold', item.group === 'batchim' ? 'text-xl' : 'text-4xl')}>{item.ko}</Ko>
      <span className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.roman}</span>
      {item.name && <Ko className="text-xs text-slate-500">{item.name}</Ko>}
    </button>
  );
}

function Picker({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="mb-1 text-sm text-slate-500">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o || 'none'}
            type="button"
            onClick={() => onChange(o)}
            className={cx(
              'h-10 min-w-10 rounded-lg px-2 font-ko text-lg ring-1',
              value === o ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:ring-slate-600',
            )}
          >
            {o || '无'}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function HangulPage() {
  const [cho, setCho] = useState('ㅎ');
  const [jung, setJung] = useState('ㅏ');
  const [jong, setJong] = useState('ㄴ');
  const syllable = compose(cho, jung, jong);

  return (
    <Page title="字母学习器" actions={<Link to="/pronunciation" className="text-sm text-blue-600">发音规则 →</Link>}>
      <Card className="mb-6">
        <h2 className="mb-3 font-semibold">音节拼合器</h2>
        <div className="mb-4 flex items-center gap-5">
          <Ko className="text-7xl font-semibold">{syllable}</Ko>
          <div className="space-y-1">
            <div className="text-slate-600 dark:text-slate-300">罗马音：{toRoman(syllable)}</div>
            <div className="text-slate-600 dark:text-slate-300">
              读音：<Ko>[{pronounce(syllable)}]</Ko>
            </div>
            <PlayButton text={syllable} />
          </div>
        </div>
        <div className="space-y-3">
          <Picker label="初声（辅音）" options={CHOSEONG} value={cho} onChange={setCho} />
          <Picker label="中声（元音）" options={JUNGSEONG} value={jung} onChange={setJung} />
          <Picker label="终声（收音）" options={COMMON_JONGSEONG} value={jong} onChange={setJong} />
        </div>
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 font-semibold">易混音对比连播</h2>
        <p className="mb-3 text-sm text-slate-500">点击组别依次连播对比，或点击单个音节细听差异</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {CONFUSING_PAIRS.map((pair) => (
            <div key={pair.label} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <button
                type="button"
                onClick={() => void speakLines(pair.items.map((ko) => ({ speaker: 'a', ko })), undefined, 0.85)}
                className="text-left text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                ▶ {pair.label}
              </button>
              <div className="flex gap-1.5">
                {pair.items.map((ko) => (
                  <button
                    key={ko}
                    type="button"
                    onClick={() => void speak(ko)}
                    className="rounded-md bg-white px-2.5 py-1 font-ko text-lg ring-1 ring-slate-200 hover:bg-blue-50 dark:bg-slate-900 dark:ring-slate-700"
                    lang="ko"
                  >
                    {ko}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {SECTIONS.map((s) => (
        <section key={s.title} className="mb-6">
          <h2 className="font-semibold">{s.title}</h2>
          <p className="mb-2 text-sm text-slate-500">{s.note}</p>
          <div className={cx('grid gap-2', s.groups[0] === 'batchim' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-4 sm:grid-cols-5')}>
            {letters
              .filter((l) => s.groups.includes(l.group))
              .map((l) => (
                <LetterTile key={l.id} item={l} />
              ))}
          </div>
        </section>
      ))}
      <div className="flex flex-wrap gap-3 text-sm text-slate-600 dark:text-slate-300">
        {Object.keys(PLACE_STYLE).map((p) => (
          <span key={p} className={cx('rounded px-2 py-0.5 ring-1', PLACE_STYLE[p])}>
            {p}
          </span>
        ))}
      </div>
    </Page>
  );
}
