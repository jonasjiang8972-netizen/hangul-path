import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { items, stages } from '../../content';
import type { StageId } from '../../content/schema';
import { chat, serverConfigured, type ChatMessage } from '../../data/server';
import { usePassedGates } from '../../app/hooks';
import { speak } from '../../shared/audio';
import { Button, Card, Ko, Page, PlayButton, cx } from '../../shared/ui';

const TOPICS = ['自我介绍', '在咖啡店点单', '问路', '周末计划', '找房子', '公司会议', '谈论社会话题', '讨论一本书或电影'];

function splitReply(text: string) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const fix = lines.filter((l) => l.startsWith('【纠错】'));
  const zh = lines.filter((l) => l.startsWith('【中文】'));
  const ko = lines.filter((l) => !l.startsWith('【纠错】') && !l.startsWith('【中文】'));
  return { fix: fix.join('\n').replace(/【纠错】/g, ''), ko: ko.join(' '), zh: zh.join(' ').replace(/【中文】/g, '') };
}

export default function ChatPage() {
  const passed = usePassedGates();
  const defaultStage = (stages.find((s) => !passed.has(s.id))?.id ?? 'L7') as StageId;
  const [stage, setStage] = useState<StageId>(defaultStage);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasServer, setHasServer] = useState<boolean | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void serverConfigured().then(setHasServer);
  }, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const order = stages.findIndex((s) => s.id === stage);
    const known = items.filter((i) => stages.findIndex((s) => s.id === i.stage) <= order);
    const next: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');
    setBusy(true);
    setError('');
    try {
      const { reply } = await chat(next, {
        stage: `${stage}（${stages[order].topik}）`,
        topic,
        words: known.flatMap((i) => (i.kind === 'word' ? [i.ko] : [])),
        grammar: known.flatMap((i) => (i.kind === 'grammar' ? [i.pattern] : [])),
      });
      setMessages([...next, { role: 'assistant', content: reply }]);
      void speak(splitReply(reply).ko);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (hasServer === false) {
    return (
      <Page title="AI 陪练">
        <Card>
          AI 陪练需要先启动本地服务（npm run server，并配置 ANTHROPIC_API_KEY），再在 <Link to="/me" className="text-blue-600">我的 → 后端服务</Link> 中填写地址和令牌。部署方法见项目 README。
        </Card>
      </Page>
    );
  }

  return (
    <Page title="AI 陪练">
      <div className="mb-4 flex flex-wrap gap-2">
        <select value={stage} onChange={(e) => setStage(e.target.value as StageId)} className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600" aria-label="阶段">
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} {s.name}（{s.topik}）
            </option>
          ))}
        </select>
        <select value={topic} onChange={(e) => setTopic(e.target.value)} className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600" aria-label="话题">
          {TOPICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {messages.length > 0 && (
          <Button variant="ghost" onClick={() => setMessages([])}>
            新对话
          </Button>
        )}
      </div>
      <p className="mb-3 text-sm text-slate-500">用韩语开始对话（如：안녕하세요!）。AI 会按所选阶段的词汇和语法回复，并指出你句子里的错误。</p>
      <div className="mb-4 space-y-3">
        {messages.map((m, i) => {
          if (m.role === 'user') {
            return (
              <div key={i} className="flex justify-end">
                <Ko className="max-w-[80%] rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2 text-white">{m.content}</Ko>
              </div>
            );
          }
          const r = splitReply(m.content);
          return (
            <div key={i} className="flex">
              <div className="max-w-[85%] space-y-1 rounded-2xl rounded-bl-sm bg-white px-4 py-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                {r.fix && <div className="rounded bg-amber-50 px-2 py-1 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">纠错：<span className="font-ko">{r.fix}</span></div>}
                <div className="flex items-start gap-2">
                  <Ko className="text-lg">{r.ko}</Ko>
                  <PlayButton text={r.ko} size="sm" />
                </div>
                {r.zh && <div className="text-sm text-slate-500">{r.zh}</div>}
              </div>
            </div>
          );
        })}
        {busy && <div className="text-sm text-slate-500">对方正在输入…</div>}
        <div ref={bottom} />
      </div>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <form
        className={cx('sticky bottom-20 flex gap-2 md:bottom-4')}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          lang="ko"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="用韩语输入…"
          className="min-w-0 flex-1 rounded-xl bg-white px-4 py-3 font-ko text-lg ring-1 ring-slate-300 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:ring-slate-600"
        />
        <Button type="submit" disabled={busy || !input.trim()}>
          发送
        </Button>
      </form>
    </Page>
  );
}
