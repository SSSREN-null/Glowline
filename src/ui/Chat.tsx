// The lyrics as a phone-style conversation, with emojis picked from the words.
import { AnimatePresence, motion } from 'framer-motion';

const spring = { type: 'spring', stiffness: 420, damping: 28 } as const;

export function Chat({ lines, line, word, history = true }: { lines: Line[]; line: number; word: number; history?: boolean }) {
  const first = Math.max(0, line - (history ? 4 : 0));
  const shown = lines.slice(first, line + 1).map((l, n) => ({ text: l.text, at: first + n })).filter((l) => l.text);
  return (
    <div className="chat">
      <AnimatePresence mode="popLayout" initial={false}>
        {shown.map(({ text, at }) => {
          const now = at === line;
          const words = text.split(/\s+/).filter(Boolean);
          const said = now ? words.slice(0, word + 1) : words;
          const icons = [...new Set(said.map(BIG.emojiFor).filter(Boolean))];
          const mine = at % 2 === 0;
          return (
            <motion.div key={at} layout className={mine ? 'msg mine' : 'msg'} style={{ originX: mine ? 1 : 0, originY: 1 }}
              initial={{ opacity: 0, scale: 0.3, y: 80 }} animate={{ opacity: now ? 1 : 0.7, scale: 1, y: 0 }}
              exit={{ opacity: 0, y: -60, scale: 0.8 }} transition={spring}>
              <motion.div layout className="bubble" transition={spring}>
                {said.map((w, k) => (
                  <motion.span key={k} initial={{ opacity: 0, scale: 0.4, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={spring}>
                    {w}{BIG.emojiFor(w) && said.findIndex((x) => BIG.emojiFor(x) === BIG.emojiFor(w)) === k ? ` ${BIG.emojiFor(w)}` : ''}
                  </motion.span>
                ))}
              </motion.div>
              {icons.length > 0 && (
                <motion.div className="react" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 12, delay: 0.15 }}>
                  {icons.slice(0, 3).join('')}
                </motion.div>
              )}
            </motion.div>
          );
        })}
        {line + 1 < lines.length && <motion.div key={`typing-${line}`} layout className={(line + 1) % 2 === 0 ? 'msg mine' : 'msg'}
          initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
          <div className="bubble dots">
            {[0, 1, 2].map((i) => (
              <motion.i key={i} animate={{ y: [0, -8, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
            ))}
          </div>
        </motion.div>}
      </AnimatePresence>
    </div>
  );
}
