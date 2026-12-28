// The big screen page layer inside the overlay window.
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BigView } from './BigView';

function App() {
  const [state, setState] = useState<GlowState | null>(null);
  useEffect(() => {
    glow.onState(setState);
    glow.state().then((first) => setState((old) => old ?? first));
  }, []);
  const on = state && !state.hidden && state.settings.big && state.lines.length > 0;
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {on && (
          <motion.div key="big" style={{ position: 'fixed', inset: 0 }} initial={{ opacity: 0 }} animate={{ opacity: state.playing ? 1 : 0.82 }} exit={{ opacity: 0 }}>
            <BigView state={state} />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
createRoot(document.getElementById('big')!).render(<App />);
