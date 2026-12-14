import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { exams } from '../../content';
import { db } from '../../data/db';
import { examMax, predictLevel } from '../../domain/exam';
import { Badge, Card, Empty, Page } from '../../shared/ui';

export default function ExamListPage() {
  const results = useLiveQuery(() => db.examResults.orderBy('takenAt').reverse().toArray(), []) ?? [];
  return (
    <Page title="TOPIK 模考">
      <p className="mb-4 text-slate-600 dark:text-slate-300">
        按 TOPIK 题型结构编写的模拟卷，计时作答，听力与阅读自动判分，TOPIK II 写作可用 AI 估分或对照范文自评。成绩用于 L2–L7 的出关判定。
      </p>
      <div className="mb-8 grid gap-3 sm:grid-cols-2">
        {exams.map((e) => (
          <Link key={e.id} to={`/exam/${e.id}`}>
            <Card className="h-full hover:ring-blue-400">
              <Badge className="mb-2 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">{e.level}</Badge>
              <div className="font-semibold">{e.title}</div>
              <div className="text-sm text-slate-500">
                听力 {e.listening.length} 题 · 阅读 {e.reading.length} 题{e.writing.length ? ` · 写作 ${e.writing.length} 题` : ''} · {e.minutes} 分钟
              </div>
            </Card>
          </Link>
        ))}
      </div>
      <h2 className="mb-2 font-semibold">历次成绩</h2>
      {results.length === 0 ? (
        <Empty>还没有模考记录。</Empty>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">时间</th>
                <th className="px-2 py-2 font-medium">考试</th>
                <th className="px-2 py-2 font-medium">听力</th>
                <th className="px-2 py-2 font-medium">写作</th>
                <th className="px-2 py-2 font-medium">阅读</th>
                <th className="px-4 py-2 font-medium">总分 / 预测等级</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {results.map((r) => {
                const lv = predictLevel(r.level, r.total);
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-2">{new Date(r.takenAt).toLocaleDateString('zh-CN')}</td>
                    <td className="px-2 py-2">{r.level}</td>
                    <td className="px-2 py-2">{r.listening}</td>
                    <td className="px-2 py-2">{r.writing ?? '—'}</td>
                    <td className="px-2 py-2">{r.reading}</td>
                    <td className="px-4 py-2 font-semibold">
                      {r.total} / {examMax(r.level)} · {lv ? `${lv} 级` : '未达级'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </Page>
  );
}
