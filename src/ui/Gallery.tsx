import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { animate, CardCache, drawCard } from './draw';
import { tr, word } from './text';

interface CardProps { id: number; settings: Settings; onSelect(): void; onFavorite(): void }

function Card({ id, settings, onSelect, onFavorite }: CardProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(settings);
  latest.current = settings;

  useEffect(() => {
    const canvas = ref.current!;
    const cache: CardCache = { key: '', line: null, chat: null };
    let visible = false;
    const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    watcher.observe(canvas);
    const stop = animate((at) => { if (visible) drawCard(canvas, id, cache, latest.current, at); });
    return () => { stop(); watcher.disconnect(); };
  }, [id]);

  const favorite = Boolean((settings.favorites >> BigInt(id)) & 1n);
  return (
    <motion.div
      layout={!settings.eco}
      className={settings.style === id ? 'card on' : 'card'}
      title={word(settings.english, DATA.NOTES[id])}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      onClick={onSelect}
      onKeyDown={e => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault(); onSelect();
        }
      }}
      tabIndex={0} role="group" aria-label={word(settings.english, DATA.STYLES[id])}
    >
      <canvas ref={ref} width={520} height={id === 36 ? 300 : 220} />
      <motion.button
        aria-label={tr(settings.english, 'Favorite', 'Kedvenc') + ' · ' + word(settings.english, DATA.STYLES[id])}
        aria-pressed={favorite}
        whileTap={{ scale: 1.5, rotate: 72 }}
        onClick={(e) => { e.stopPropagation(); onFavorite(); }}
      >
        {favorite ? '★' : '☆'}
      </motion.button>
      <div>
        {word(settings.english, DATA.STYLES[id])}
        <span>{word(settings.english, DATA.KINDS[id])}</span>
      </div>
    </motion.div>
  );
}

interface Props { ids: number[]; settings: Settings; onSelect(id: number): void; onFavorite(id: number): void }

export function Gallery({ ids, settings, onSelect, onFavorite }: Props) {
  return (
    <div id="gallery">
      <AnimatePresence mode="popLayout">
        {ids.map((id) => (
          <Card key={id} id={id} settings={settings} onSelect={() => onSelect(id)} onFavorite={() => onFavorite(id)} />
        ))}
      </AnimatePresence>

    </div>
  );
}
