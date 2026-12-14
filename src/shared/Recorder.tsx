import { useEffect, useRef, useState } from 'react';
import { pickBestRecognition } from '../domain/hangul';
import { speak } from './audio';
import { cx } from './ui';

type RecAlternative = { transcript: string };
type Rec = {
  start(): void;
  stop(): void;
  abort(): void;
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<RecAlternative>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function recognitionCtor(): (new () => Rec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const canRecord = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/**
 * 跟读：播放原音（支持慢速）→ 录音并识别打分 → 回放对比与逐字反馈。
 * 录音只保存在内存里，离开页面即丢弃。
 */
export default function Recorder({ text, compact = false }: { text: string; compact?: boolean }) {
  const [recording, setRecording] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [result, setResult] = useState<{ heard: string; score: number; diff: { ch: string; ok: boolean }[] } | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const mr = useRef<MediaRecorder | null>(null);
  const sr = useRef<Rec | null>(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
    sr.current?.abort();
  }, [url]);

  const hasRecord = canRecord();
  const hasRecog = !!recognitionCtor();
  if (!hasRecord && !hasRecog) return null;

  function startRecognition() {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = 'ko-KR';
    r.interimResults = false;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      const first = e.results[0];
      const alts: string[] = [];
      for (let i = 0; i < first.length; i++) alts.push(first[i].transcript);
      setResult(pickBestRecognition(alts, text));
    };
    r.onerror = () => setError('没有识别到清晰声音，请靠近麦克风再试一次。');
    r.onend = () => {
      sr.current = null;
      setListening(false);
    };
    sr.current = r;
    setListening(true);
    r.start();
  }

  async function togglePractice() {
    setError('');
    if (recording || listening) {
      mr.current?.stop();
      sr.current?.stop();
      return;
    }
    setResult(null);
    if (hasRecog) startRecognition();
    if (!hasRecord) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
        });
      };
      mr.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError('无法使用麦克风，请在浏览器中允许麦克风权限。');
    }
  }

  const active = recording || listening;
  const btn = 'rounded-full px-3 py-1.5 text-sm ring-1 ring-slate-300 hover:bg-slate-50 dark:ring-slate-600 dark:hover:bg-slate-800';

  return (
    <div className={cx('flex flex-wrap items-center gap-2', compact ? 'mt-1' : 'mt-3')}>
      <button type="button" className={btn} onClick={() => void speak(text)}>
        原音
      </button>
      <button type="button" className={btn} onClick={() => void speak(text, 0.65)}>
        慢速 0.65×
      </button>
      <button
        type="button"
        className={cx(btn, active && 'bg-red-600 text-white ring-red-600 hover:bg-red-700')}
        onClick={() => void togglePractice()}
      >
        {active ? '停止' : hasRecord && hasRecog ? '跟读并打分' : hasRecord ? '跟读录音' : '识别打分'}
      </button>
      {url && !recording && (
        <button type="button" className={btn} onClick={() => void new Audio(url).play()}>
          听我的
        </button>
      )}
      {result && (
        <span className="flex flex-wrap items-center gap-1.5 text-sm">
          <span>
            识别为 <span lang="ko" className="font-ko">{result.heard || '（空）'}</span>
          </span>
          <span
            className={cx(
              'font-semibold',
              result.score >= 85 ? 'text-green-700 dark:text-green-400' : result.score >= 60 ? 'text-amber-700 dark:text-amber-400' : 'text-red-700 dark:text-red-400',
            )}
          >
            {result.score} 分
          </span>
          {result.score < 100 && result.diff.length > 0 && (
            <span lang="ko" className="font-ko rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800" title="绿色为匹配音节，红色为待改善音节">
              {result.diff.map((d, i) => (
                <span key={i} className={d.ok ? 'text-green-700 dark:text-green-400' : 'font-semibold text-red-600 underline dark:text-red-400'}>
                  {d.ch}
                </span>
              ))}
            </span>
          )}
        </span>
      )}
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
