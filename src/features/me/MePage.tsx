import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveSettings } from '../../data/db';
import { downloadJson, exportAll, importAll, resetAll } from '../../data/backup';
import { localDate, streak } from '../../domain/date';
import { MASTERY_LABEL, Rating, type Mastery } from '../../domain/srs';
import { useMasteryMap, useSettings } from '../../app/hooks';
import { canSpeak, listKoreanVoices, speak } from '../../shared/audio';
import { Button, Card, MASTERY_STYLE, Page, cx } from '../../shared/ui';
import { health } from '../../data/server';
import { syncNow } from '../../data/sync';

function Heatmap({ counts }: { counts: Map<string, number> }) {
  const days: { date: string; n: number }[] = [];
  const d = new Date();
  d.setDate(d.getDate() - 7 * 12 + 1);
  for (let i = 0; i < 7 * 12; i++) {
    const date = localDate(d.getTime());
    days.push({ date, n: counts.get(date) ?? 0 });
    d.setDate(d.getDate() + 1);
  }
  const level = (n: number) =>
    n === 0 ? 'bg-slate-200 dark:bg-slate-800' : n < 20 ? 'bg-blue-200 dark:bg-blue-900' : n < 60 ? 'bg-blue-400 dark:bg-blue-700' : 'bg-blue-600 dark:bg-blue-500';
  return (
    <div className="grid w-fit auto-cols-max grid-flow-col grid-rows-7 gap-1">
      {days.map((x) => (
        <div key={x.date} title={`${x.date}：${x.n} 次`} className={cx('h-3.5 w-3.5 rounded-sm', level(x.n))} />
      ))}
    </div>
  );
}

export default function MePage() {
  const settings = useSettings();
  const mastery = useMasteryMap();
  const days = useLiveQuery(() => db.studyDays.toArray(), []) ?? [];
  const since = Date.now() - 30 * 86400000;
  const logs = useLiveQuery(() => db.reviewLogs.where('reviewedAt').above(since).toArray(), []) ?? [];
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [serverMsg, setServerMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listKoreanVoices());

  useEffect(() => {
    if (!canSpeak()) return;
    const refresh = () => setVoices(listKoreanVoices());
    refresh();
    speechSynthesis.addEventListener?.('voiceschanged', refresh);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', refresh);
  }, []);

  const counts = new Map(days.map((d) => [d.date, d.reviews + d.newItems]));
  const active = days.filter((d) => d.reviews > 0 || d.lessons > 0).map((d) => d.date);
  const minutes = Math.round(days.reduce((s, d) => s + d.seconds, 0) / 60);
  const retained = logs.filter((l) => l.stateBefore === 2).length;
  const retention = retained ? logs.filter((l) => l.stateBefore === 2 && l.rating !== Rating.Again).length / retained : null;
  const byMastery: Record<Mastery, number> = { new: 0, learning: 0, familiar: 0, mastered: 0 };
  for (const v of mastery.values()) byMastery[v]++;

  async function onImport(file: File) {
    try {
      const rows = await importAll(JSON.parse(await file.text()));
      setMsg(`已导入 ${rows} 条记录。`);
    } catch (e) {
      setMsg(`导入失败：${(e as Error).message}`);
    }
  }

  return (
    <Page title="我的">
      <h2 className="mb-2 font-semibold">学习统计</h2>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['连续天数', streak(active)],
          ['累计学习', `${minutes} 分钟`],
          ['已学条目', mastery.size],
          ['30 天保持率', retention === null ? '—' : `${Math.round(retention * 100)}%`],
        ].map(([k, v]) => (
          <Card key={k as string} className="text-center">
            <div className="text-2xl font-bold">{v}</div>
            <div className="text-sm text-slate-500">{k}</div>
          </Card>
        ))}
      </div>
      <Card className="mb-4">
        <div className="mb-2 text-sm text-slate-500">最近 12 周（复习 + 新学条目数）</div>
        <Heatmap counts={counts} />
        <div className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(byMastery) as Mastery[])
            .filter((k) => k !== 'new')
            .map((k) => (
              <span key={k} className={cx('rounded-full px-3 py-1 text-sm', MASTERY_STYLE[k])}>
                {MASTERY_LABEL[k]} {byMastery[k]}
              </span>
            ))}
        </div>
      </Card>

      <h2 className="mt-8 mb-2 font-semibold">设置</h2>
      <Card className="mb-4 space-y-5">
        <label className="block">
          <div className="mb-1 flex justify-between">
            <span>目标记忆保持率</span>
            <span className="font-medium">{Math.round(settings.retention * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.85}
            max={0.95}
            step={0.01}
            value={settings.retention}
            onChange={(e) => void saveSettings({ retention: Number(e.target.value) })}
            className="w-full"
          />
          <div className="text-sm text-slate-500">越高复习越频繁、记得越牢。默认 90%。</div>
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>每日复习上限</span>
          <input
            type="number"
            min={20}
            max={500}
            value={settings.dailyReviewLimit}
            onChange={(e) => void saveSettings({ dailyReviewLimit: Math.max(20, Number(e.target.value) || 150) })}
            className="w-24 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600"
          />
        </label>
        <label className="block">
          <div className="mb-1 flex justify-between">
            <span>发音语速</span>
            <span className="font-medium">{settings.speechRate.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.2}
            step={0.05}
            value={settings.speechRate}
            onChange={(e) => void saveSettings({ speechRate: Number(e.target.value) })}
            className="w-full"
          />
        </label>
        {canSpeak() && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span>韩语发音音色（浏览器合成）</span>
              <button
                type="button"
                className="text-sm text-blue-600 hover:underline"
                onClick={() => void speak('안녕하세요. 한국어 발음 연습입니다.', settings.speechRate)}
              >
                试听
              </button>
            </div>
            <select
              value={settings.speechVoice}
              onChange={(e) => void saveSettings({ speechVoice: e.target.value })}
              className="w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600"
            >
              <option value="">自动选择最佳音色{voices[0] ? `（当前：${voices[0].name}）` : ''}</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        )}
        <label className="flex items-center justify-between gap-3">
          <span>字母课显示罗马音</span>
          <input type="checkbox" className="h-5 w-5" checked={settings.showRoman} onChange={(e) => void saveSettings({ showRoman: e.target.checked })} />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>解锁全部课程（跳过顺序限制）</span>
          <input type="checkbox" className="h-5 w-5" checked={settings.unlockAll} onChange={(e) => void saveSettings({ unlockAll: e.target.checked })} />
        </label>
      </Card>

      <h2 className="mt-8 mb-2 font-semibold">后端服务（可选）</h2>
      <Card className="mb-4 space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          用 <code>npm run server</code> 在自己电脑或服务器上启动本地服务（网站 + API + 本地 SQLite 数据库）后，可以使用多设备同步、AI 写作批改和 AI 陪练。通过本地服务打开网站时，地址留空即可。
        </p>
        <label className="block">
          <span className="text-sm">后端地址（留空 = 当前网站）</span>
          <input
            value={settings.serverUrl}
            onChange={(e) => void saveSettings({ serverUrl: e.target.value.trim() })}
            placeholder="例如 http://192.168.1.10:8787"
            className="mt-1 w-full rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600"
          />
        </label>
        <label className="block">
          <span className="text-sm">访问令牌（APP_TOKEN）</span>
          <input
            type="password"
            value={settings.serverToken}
            onChange={(e) => void saveSettings({ serverToken: e.target.value.trim() })}
            autoComplete="off"
            className="mt-1 w-full rounded-lg bg-white px-3 py-2 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setServerMsg('');
              try {
                const h = await health();
                setServerMsg(`连接成功。AI：${h.ai ? '可用' : '未配置'}；同步：${h.sync ? '可用' : '未配置'}。`);
              } catch (e) {
                setServerMsg((e as Error).message);
              }
            }}
          >
            测试连接
          </Button>
          <Button
            disabled={!settings.serverToken || busy}
            onClick={async () => {
              setBusy(true);
              setServerMsg('同步中…');
              try {
                const r = await syncNow();
                setServerMsg(`同步完成：上传 ${r.pushed} 条，合并 ${r.pulled} 条。`);
              } catch (e) {
                setServerMsg((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            立即同步
          </Button>
        </div>
        {settings.lastPushAt > 0 && <p className="text-sm text-slate-500">上次同步：{new Date(settings.lastPushAt).toLocaleString('zh-CN')}</p>}
        {serverMsg && <p className="text-sm">{serverMsg}</p>}
      </Card>

      <h2 className="mt-8 mb-2 font-semibold">数据</h2>
      <Card className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">学习数据只保存在这个浏览器里。建议每周导出一次备份，换设备时导入即可。</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={async () => downloadJson(await exportAll(), `hangul-path-backup-${localDate()}.json`)}>导出备份</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            导入备份
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (confirm('确定清空全部学习记录吗？此操作不能撤销，建议先导出备份。')) {
                await resetAll();
                setMsg('已清空。');
              }
            }}
          >
            清空数据
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && confirm('导入会覆盖当前的全部学习记录，继续吗？')) void onImport(f);
            e.target.value = '';
          }}
        />
        {msg && <p className="text-sm">{msg}</p>}
      </Card>
    </Page>
  );
}
