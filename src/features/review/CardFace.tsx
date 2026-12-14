import type { Item } from '../../content/schema';
import type { Direction } from '../../data/db';
import { pronounce } from '../../domain/hangul';
import { Ko, PlayButton } from '../../shared/ui';

export function CardFront({ item, direction }: { item: Item; direction: Direction }) {
  if (direction === 'produce' && item.kind === 'word') {
    return (
      <div className="text-center">
        <div className="mb-1 text-sm text-slate-500">用韩语怎么说？</div>
        <div className="text-3xl font-semibold">{item.zh}</div>
      </div>
    );
  }
  switch (item.kind) {
    case 'hangul':
      return (
        <div className="flex flex-col items-center gap-3">
          <Ko className={item.group === 'batchim' ? 'text-4xl font-semibold' : 'text-7xl font-semibold'}>{item.ko}</Ko>
          <PlayButton text={item.sample} />
        </div>
      );
    case 'word':
      return (
        <div className="flex flex-col items-center gap-3">
          <Ko className="text-5xl font-semibold">{item.ko}</Ko>
          <PlayButton text={item.ko} />
        </div>
      );
    case 'grammar':
      return (
        <div className="text-center">
          <div className="mb-1 text-sm text-slate-500">这个语法是什么意思、怎么接？</div>
          <Ko className="text-4xl font-semibold">{item.pattern}</Ko>
        </div>
      );
    case 'rule':
      return <Ko className="text-4xl">{item.ko}</Ko>;
  }
}

export function CardBack({ item, direction }: { item: Item; direction: Direction }) {
  switch (item.kind) {
    case 'hangul':
      return (
        <div className="text-center">
          <div className="text-2xl font-semibold">{item.roman}</div>
          {item.name && <Ko className="text-slate-500">{item.name}</Ko>}
          <div className="mt-2 text-slate-600 dark:text-slate-300">{item.tip}</div>
        </div>
      );
    case 'word': {
      const p = pronounce(item.ko);
      return (
        <div className="text-center">
          {direction === 'produce' ? (
            <div className="mb-2 flex items-center justify-center gap-3">
              <Ko className="text-4xl font-semibold">{item.ko}</Ko>
              <PlayButton text={item.ko} />
            </div>
          ) : (
            <div className="text-2xl font-semibold">{item.zh}</div>
          )}
          <div className="text-sm text-slate-500">
            {item.pos}
            {item.hanja ? ` · ${item.hanja}` : ''}
            {p !== item.ko && (
              <>
                {' · 读音 '}
                <Ko>[{p}]</Ko>
              </>
            )}
          </div>
          {item.example && (
            <div className="mt-3">
              <div className="flex items-center justify-center gap-2">
                <Ko className="text-lg">{item.example.ko}</Ko>
                <PlayButton text={item.example.ko} size="sm" />
              </div>
              <div className="text-sm text-slate-500">{item.example.zh}</div>
            </div>
          )}
        </div>
      );
    }
    case 'grammar':
      return (
        <div className="text-center">
          <div className="text-xl font-semibold">{item.title}</div>
          <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.form}</div>
          <div className="mt-3 flex items-center justify-center gap-2">
            <Ko className="text-lg">{item.examples[0].ko}</Ko>
            <PlayButton text={item.examples[0].ko} size="sm" />
          </div>
          <div className="text-sm text-slate-500">{item.examples[0].zh}</div>
        </div>
      );
    case 'rule':
      return <div className="text-center">{item.zh}</div>;
  }
}
