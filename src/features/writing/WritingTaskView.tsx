import type { WritingTask } from '../../content/schema';
import { colloquialEndings, countChars, TASK_LABEL } from '../../domain/writing';
import { Card, Ko, cx } from '../../shared/ui';
import type { GradeResult } from '../../data/server';

export function Chart({ chart }: { chart: NonNullable<WritingTask['chart']> }) {
  const max = Math.max(...chart.data.map((d) => d.value));
  return (
    <figure className="my-3">
      <figcaption className="mb-2 text-center font-ko font-semibold" lang="ko">
        {chart.title}（{chart.unit}）
      </figcaption>
      <div className="space-y-1.5">
        {chart.data.map((d) => (
          <div key={d.label} className="flex items-center gap-2 text-sm">
            <span lang="ko" className="w-28 shrink-0 text-right font-ko">
              {d.label}
            </span>
            <div className="h-5 flex-1 rounded bg-slate-100 dark:bg-slate-800">
              <div className="h-5 rounded bg-blue-500" style={{ width: `${(d.value / max) * 100}%` }} />
            </div>
            <span className="w-12 tabular-nums">
              {d.value}
              {chart.unit}
            </span>
          </div>
        ))}
      </div>
    </figure>
  );
}

export function TaskPrompt({ task }: { task: WritingTask }) {
  return (
    <div>
      <div className="mb-1 text-sm font-semibold text-blue-700 dark:text-blue-300">
        {TASK_LABEL[task.type]} · {task.points} 分
      </div>
      <p className="mb-2 text-slate-700 dark:text-slate-300">{task.instruction}</p>
      <div className="rounded-lg bg-slate-50 p-3 font-ko leading-relaxed whitespace-pre-line dark:bg-slate-800" lang="ko">
        {task.material}
      </div>
      {task.chart && <Chart chart={task.chart} />}
    </div>
  );
}

export function WritingEditor({ task, value, onChange, disabled }: { task: WritingTask; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const n = countChars(value);
  const short = task.type <= 52;
  const bad = task.type >= 53 ? colloquialEndings(value) : [];
  const out = (task.minChars && n < task.minChars) || (task.maxChars && n > task.maxChars);
  return (
    <div className="mt-3">
      <textarea
        lang="ko"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={short ? 3 : task.type === 53 ? 7 : 14}
        placeholder={short ? 'ㄱ：…\nㄴ：…' : '在这里写作（书面语体 -ㄴ/는다）'}
        className="w-full rounded-xl bg-white p-3 font-ko text-lg leading-relaxed ring-1 ring-slate-300 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:ring-slate-600"
        spellCheck={false}
      />
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm">
        <span className={cx(out && value ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500')}>
          {n} 字（含空格）{task.minChars ? ` · 要求 ${task.minChars}–${task.maxChars}` : ''}
        </span>
        {bad.length > 0 && <span className="text-amber-700 dark:text-amber-400">检测到口语体：{bad.slice(0, 3).join('、')}，53/54 题应改为 -ㄴ/는다</span>}
      </div>
    </div>
  );
}

export function ModelAnswer({ task }: { task: WritingTask }) {
  return (
    <Card className="mt-3 bg-green-50 ring-green-200 dark:bg-green-950/40 dark:ring-green-900">
      <div className="mb-1 font-semibold">范文</div>
      <Ko className="block leading-relaxed whitespace-pre-line">{task.model}</Ko>
      <div className="mt-3 mb-1 font-semibold">评分要点</div>
      <ul className="list-disc space-y-0.5 pl-5 text-sm">
        {task.rubric.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </Card>
  );
}

export function GradeView({ g }: { g: GradeResult }) {
  return (
    <Card className="mt-3">
      <div className="mb-2 text-xl font-bold">
        AI 估分：{g.score} / {g.maxScore}
      </div>
      <p className="mb-3">{g.summary}</p>
      <dl className="mb-3 grid gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="font-semibold">内容</dt>
          <dd>{g.content}</dd>
        </div>
        <div>
          <dt className="font-semibold">结构</dt>
          <dd>{g.structure}</dd>
        </div>
        <div>
          <dt className="font-semibold">语言</dt>
          <dd>{g.language}</dd>
        </div>
      </dl>
      {g.corrections.length > 0 && (
        <>
          <div className="mb-1 font-semibold">逐句修改</div>
          <ul className="space-y-2 text-sm">
            {g.corrections.map((c, i) => (
              <li key={i} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                <div lang="ko" className="font-ko text-red-700 line-through dark:text-red-400">
                  {c.original}
                </div>
                <div lang="ko" className="font-ko text-green-700 dark:text-green-400">
                  {c.revised}
                </div>
                <div className="text-slate-600 dark:text-slate-300">{c.reason}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 text-xs text-slate-500">AI 估分仅供参考，与正式考试评分可能有差异。</p>
    </Card>
  );
}
