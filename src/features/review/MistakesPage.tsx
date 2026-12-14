import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getItem, itemFront, itemMeaning, lessonOfItem, lessonItems } from '../../content';
import { db } from '../../data/db';
import { questionsFor, shuffle, type Question } from '../../domain/quiz';
import { Button, Card, Empty, Ko, Page } from '../../shared/ui';
import QuizRunner, { type QuizResult } from '../lesson/QuizRunner';

export default function MistakesPage() {
  const mistakes = useLiveQuery(() => db.mistakes.orderBy('lastWrongAt').reverse().toArray(), []) ?? [];
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const list = mistakes.map((m) => ({ m, item: getItem(m.itemId) })).filter((x) => x.item);

  function start() {
    const qs = list.flatMap(({ item }) => {
      const lesson = lessonOfItem(item!.id);
      const pool = lesson ? lessonItems(lesson) : [item!];
      const all = questionsFor(item!, pool);
      return all.length ? [all[Math.floor(Math.random() * all.length)]] : [];
    });
    setResult(null);
    setQuestions(shuffle(qs).slice(0, 20));
  }

  if (questions) {
    return (
      <Page title="错题重练">
        {result ? (
          <Card className="p-6 text-center">
            <p className="mb-4 text-lg">
              答对 {result.correct} / {result.total}。连续答对 3 次的题会自动移出错题本。
            </p>
            <Button onClick={() => setQuestions(null)}>返回错题本</Button>
          </Card>
        ) : (
          <QuizRunner questions={questions} source="mistakes" onFinish={setResult} />
        )}
      </Page>
    );
  }

  return (
    <Page title="错题本" actions={list.length > 0 && <Button onClick={start}>错题重练</Button>}>
      {list.length === 0 ? (
        <Empty>暂时没有错题。练习和小测中答错的题会自动收集到这里。</Empty>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map(({ m, item }) => (
              <li key={m.itemId} className="flex items-center gap-3 py-2.5">
                <Ko className="text-xl">{itemFront(item!)}</Ko>
                <span className="text-slate-600 dark:text-slate-300">{itemMeaning(item!)}</span>
                <span className="ml-auto text-sm text-slate-500">
                  错 {m.wrong} 次 · 连对 {m.streak}/3
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
