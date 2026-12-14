import { useEffect, useRef, useState } from 'react';
import { similarity } from '../domain/hangul';
import { speak } from './audio';
import { cx } from './ui';

type Rec = { start(): void; stop(): void; abort(): void; lang: string; interimResults: boolean; maxAlternatives: number; onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null };

function recognitionCtor(): (new () => Rec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const canRecord = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/**
 * 跟读：播放原音 → 录自己的声音 → 回放对比；浏览器支持语音识别时可打分。
 * 录音只保存在内存里，离开页面即丢弃。
 */
export default function Recorder({ text, compact = false }: { text: string; compact?: boolean }) {
  const [recording, setRecording] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const mr = useRef<MediaRecorder | null>(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  if (!canRecord() && !recognitionCtor()) return null;

  async function toggleRecord() {
    setError('');
    if (recording) {
      mr.current?.stop();
      return;
    }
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

  function recognize() {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    setError('');
    const r = new Ctor();
    r.lang = 'ko-KR';
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => setHeard(e.results[0][0].transcript);
    r.onerror = () => setError('没有识别到声音，请再试一次。');
    r.onend = () => setListening(false);
    setHeard(null);
    setListening(true);
    r.start();
  }

  const score = heard !== null ? Math.round(similarity(heard, text) * 100) : null;
  const btn = 'rounded-full px-3 py-1.5 text-sm ring-1 ring-slate-300 hover:bg-slate-50 dark:ring-slate-600 dark:hover:bg-slate-800';

  return (
    <div className={cx('flex flex-wrap items-center gap-2', compact ? 'mt-1' : 'mt-3')}>
      <button type="button" className={btn} onClick={() => void speak(text)}>
        原音
      </button>
      {canRecord() && (
        <button type="button" className={cx(btn, recording && 'bg-red-600 text-white ring-red-600 hover:bg-red-700')} onClick={() => void toggleRecord()}>
          {recording ? '停止录音' : '跟读录音'}
        </button>
      )}
      {url && !recording && (
        <button type="button" className={btn} onClick={() => void new Audio(url).play()}>
          听我的
        </button>
      )}
      {recognitionCtor() && (
        <button type="button" className={cx(btn, listening && 'bg-blue-600 text-white ring-blue-600')} onClick={recognize} disabled={listening}>
          {listening ? '请朗读…' : '识别打分'}
        </button>
      )}
      {score !== null && (
        <span className="text-sm">
          识别为 <span lang="ko" className="font-ko">{heard || '（空）'}</span> ·{' '}
          <span className={cx('font-semibold', score >= 85 ? 'text-green-700 dark:text-green-400' : score >= 60 ? 'text-amber-700 dark:text-amber-400' : 'text-red-700 dark:text-red-400')}>{score} 分</span>
        </span>
      )}
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
