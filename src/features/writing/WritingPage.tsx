import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { getWritingTask, writingTasks } from '../../content';
import { db } from '../../data/db';
import { gradeWriting, serverConfigured, type GradeResult } from '../../data/server';
import { countChars, TASK_LABEL } from '../../domain/writing';
import { Badge, Button, Card, Empty, Ko, Page } from '../../shared/ui';
import { GradeView, ModelAnswer, TaskPrompt, WritingEditor } from './WritingTaskView';

export function WritingListPage() {
  const subs = useLiveQuery(() => db.writings.toArray(), []) ?? [];
  return (
    <Page title="写作训练">
      <p className="mb-4 text-slate-600 dark:text-slate-300">
        TOPIK II 写作共 4 题：51、52 句子填空（各 10 分），53 图表说明文 200–300 字（30 分），54 论述文 600–700 字（50 分）。写完可看范文，配置后端后可用 AI 按评分要点批改。
      </p>
      {writingTasks.length === 0 ? (
        <Empty>内容制作中。</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {writingTasks.map((t) => {
            const mine = subs.filter((s) => s.taskId === t.id);
            return (
              <Link key={t.id} to={`/writing/${t.id}`}>
                <Card className="h-full hover:ring-blue-400">
                  <div className="font-semibold">{TASK_LABEL[t.type]}</div>
                  <Ko className="mt-1 line-clamp-2 block text-sm text-slate-600 dark:text-slate-300">{t.material}</Ko>
                  <div className="mt-2 flex gap-2">
                    <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t.stage} 起</Badge>
                    {mine.length > 0 && <Badge className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">已写 {mine.length} 次</Badge>}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </Page>
  );
}

export default function WritingPage() {
  const { id = '' } = useParams();
  const task = getWritingTask(id);
  const [text, setText] = useState('');
  const [showModel, setShowModel] = useState(false);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [hasServer, setHasServer] = useState(false);
  const history = useLiveQuery(() => db.writings.where('taskId').equals(id).reverse().sortBy('createdAt'), [id]) ?? [];

  useEffect(() => {
    void serverConfigured().then(setHasServer);
  }, []);
  if (!task) return <Page title="题目不存在">请从写作训练页进入。</Page>;

  async function save(score: number | null, feedback?: GradeResult) {
    await db.writings.add({ taskId: task!.id, text, chars: countChars(text), score, feedback, source: 'practice', createdAt: Date.now() });
  }

  async function aiGrade() {
    setBusy(true);
    setMsg('');
    try {
      const g = await gradeWriting(task!, text);
      setGrade(g);
      await save(g.score, g);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title={TASK_LABEL[task.type]} actions={<Link to="/writing" className="text-sm text-blue-600">返回</Link>}>
      <Card className="mb-4">
        <TaskPrompt task={task} />
        <WritingEditor task={task} value={text} onChange={setText} />
        <div className="mt-3 flex flex-wrap gap-2">
          {hasServer ? (
            <Button disabled={!text.trim() || busy} onClick={() => void aiGrade()}>
              {busy ? 'AI 批改中…' : 'AI 批改'}
            </Button>
          ) : (
            <Button
              disabled={!text.trim()}
              onClick={async () => {
                await save(null);
                setShowModel(true);
                setMsg('已保存。对照范文自查；在“我的 → 后端服务”配置后可用 AI 批改。');
              }}
            >
              保存并对照范文
            </Button>
          )}
          <Button variant="secondary" onClick={() => setShowModel((v) => !v)}>
            {showModel ? '隐藏范文' : '看范文'}
          </Button>
        </div>
        {msg && <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">{msg}</p>}
      </Card>
      {grade && <GradeView g={grade} />}
      {showModel && <ModelAnswer task={task} />}
      {history.length > 0 && (
        <>
          <h2 className="mt-6 mb-2 font-semibold">我的历次作答</h2>
          {history.map((h) => (
            <Card key={h.id} className="mb-2">
              <div className="mb-1 text-sm text-slate-500">
                {new Date(h.createdAt).toLocaleString('zh-CN')} · {h.chars} 字{h.score !== null ? ` · ${h.score} / ${task.points} 分` : ''}
                {h.source === 'exam' ? ' · 模考' : ''}
              </div>
              <Ko className="line-clamp-3 block whitespace-pre-line">{h.text}</Ko>
              <button type="button" className="mt-1 text-sm text-blue-600" onClick={() => setText(h.text)}>
                载入继续修改
              </button>
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
