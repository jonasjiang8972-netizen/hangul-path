import { useState } from 'react';
import { items } from '../../content';
import type { RuleItem } from '../../content/schema';
import Recorder from '../../shared/Recorder';
import { Badge, Card, Ko, Page, PlayButton } from '../../shared/ui';

const rules = items.filter((i): i is RuleItem => i.kind === 'rule');

export default function PronunciationPage() {
  const [practice, setPractice] = useState<string | null>(null);
  return (
    <Page title="发音规则">
      <p className="mb-4 text-slate-600 dark:text-slate-300">韩语“写的”和“读的”经常不一样。下面是最常用的音变规则，方括号里是实际读音。</p>
      <div className="space-y-4">
        {rules.map((r) => (
          <Card key={r.id}>
            <div className="mb-1 flex items-center gap-2">
              <h2 className="text-lg font-semibold">{r.zh}</h2>
              <Ko className="text-slate-500">{r.ko}</Ko>
              <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{r.stage} 起</Badge>
            </div>
            <p className="mb-3 text-slate-700 dark:text-slate-300">{r.explain}</p>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {r.examples.map((ex) => (
                <li key={ex.written} className="py-2">
                  <div className="flex items-center gap-3">
                    <PlayButton text={ex.written} size="sm" />
                    <Ko className="text-xl">{ex.written}</Ko>
                    <span className="text-slate-400">→</span>
                    <Ko className="text-xl text-blue-700 dark:text-blue-300">[{ex.spoken}]</Ko>
                    <span className="ml-auto text-sm text-slate-500">{ex.zh}</span>
                    <button
                      type="button"
                      className="text-xs text-slate-500 hover:text-blue-600"
                      onClick={() => setPractice((p) => (p === ex.written ? null : ex.written))}
                    >
                      {practice === ex.written ? '收起' : '跟读'}
                    </button>
                  </div>
                  {practice === ex.written && <Recorder text={ex.written} compact />}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </Page>
  );
}
