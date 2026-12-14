import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { passages, stages } from '../../content';
import { db } from '../../data/db';
import { Badge, Card, Empty, Page } from '../../shared/ui';

export default function PassageListPage({ type }: { type: 'reading' | 'listening' }) {
  const progress = useLiveQuery(() => db.passageProgress.toArray(), []) ?? [];
  const done = new Map(progress.map((p) => [p.passageId, p]));
  const list = passages.filter((p) => p.type === type);
  const title = type === 'reading' ? '分级阅读' : '分级听力';
  return (
    <Page title={title}>
      <p className="mb-4 text-slate-600 dark:text-slate-300">
        {type === 'reading' ? '按阶段分级的短文，点任意词可查看内置词典释义。' : '按阶段分级的听力材料，先听后答，再看原文跟读。'}题型参照 TOPIK。
      </p>
      {list.length === 0 && <Empty>内容制作中。</Empty>}
      {stages
        .filter((s) => list.some((p) => p.stage === s.id))
        .map((s) => (
          <section key={s.id} className="mb-5">
            <h2 className="mb-2 font-semibold">
              {s.id} {s.name} <span className="text-sm font-normal text-slate-500">· {s.topik}</span>
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {list
                .filter((p) => p.stage === s.id)
                .map((p) => {
                  const d = done.get(p.id);
                  return (
                    <Link key={p.id} to={`/passage/${p.id}`}>
                      <Card className="h-full hover:ring-blue-400">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{p.title}</span>
                          <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{p.genre}</Badge>
                          {d && (
                            <span className="ml-auto text-sm text-green-700 dark:text-green-400">
                              {d.correct}/{d.total}
                            </span>
                          )}
                        </div>
                      </Card>
                    </Link>
                  );
                })}
            </div>
          </section>
        ))}
    </Page>
  );
}
