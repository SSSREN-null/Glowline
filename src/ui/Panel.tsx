import { motion } from 'framer-motion';
import { hex, tr } from './text';

interface Props { settings: Settings; hidden: boolean; displays: NonNullable<GlowState['displays']>; set(patch: Partial<Settings>): void }

export function Panel({ settings: s, hidden, displays, set }: Props) {
  const t = (en: string, hu: string) => tr(s.english, en, hu);

  const chat = s.big ? s.bigStyle === 10 : s.style === 36;
  const toggle = (label: string, checked: boolean, onChange: () => void) => (
    <label>
      {label}
      <input type="checkbox" checked={checked} onChange={onChange} />
    </label>
  );
  const slider = (label: string, key: 'size' | 'weight' | 'opacity', min: number, max: number, step: number, unit = '') => (
    <div>
      <label>{label}<span>{s[key]}{unit}</span></label>
      <input aria-label={label} type="range" min={min} max={max} step={step} value={s[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
    </div>
  );
  const choices = (names: string[], key: 'place' | 'align' | 'motion') => (
    <div className="row">
      {names.map((name, i) => (
        <motion.button key={i} aria-pressed={s[key] === i} whileTap={{ scale: 0.93 }} className={s[key] === i ? 'on' : ''} onClick={() => set({ [key]: i })}>
          {name}
        </motion.button>
      ))}
    </div>
  );

  return (
    <motion.aside id="panel" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
      <h2>{t('Display mode · Ctrl+Alt+Shift+F', 'Megjelenítés · Ctrl+Alt+Shift+F')}</h2>
      <div className="row">
        <button className={s.big ? '' : 'on'} onClick={() => set({ big: false })}>{t('Windowed', 'Ablakos')}</button>
        <button className={s.big ? 'on' : ''} onClick={() => set({ big: true })}>{t('Big screen', 'Nagy képernyő')}</button>
      </div>
      {displays.length > 1 || s.displayId !== 0 ? <div className="display-choice">
        <label htmlFor="display-target">{t('Lyrics display', 'Felirat kijelzője')}</label>
        <select id="display-target" value={s.displayId} onChange={e => set({ displayId: Number(e.target.value) })}>
          <option value={0}>{t('Primary display · Automatic', 'Elsődleges kijelző · Automatikus')}</option>
          {displays.filter(d => d.id !== 0).map((d, i) => <option key={d.id} value={d.id}>
            {d.label || t('Display', 'Kijelző') + ' ' + (i + 1)} · {d.width}×{d.height}{d.primary ? ' · ' + t('Primary', 'Elsődleges') : ''}
          </option>)}
          {!!s.displayId && !displays.some(d => d.id === s.displayId) && <option value={s.displayId}>
            {t('Disconnected · Using primary', 'Leválasztva · Elsődleges aktív')}
          </option>}
        </select>
      </div> : null}
      {s.big && <><h2>{t('Big screen style', 'Nagy képernyős stílus')}</h2>
      <select className="screen-select" aria-label={t('Big screen style','Nagy képernyős stílus')} value={s.bigStyle}
        onChange={e => set({ bigStyle: Number(e.target.value), big: true })}>
        {BIG.NAMES.map(([en, hu], i) => <option key={en} value={i}>{String(i + 1).padStart(2, '0')} · {t(en, hu)}</option>)}
      </select>
      <button className="screen-select" onClick={() => { if (hidden) glow.toggleHidden(); glow.hideMenu(); }}>{t('View full screen', 'Teljes képernyő')} ↗</button></>}

      <h2>{t('Lyrics', 'Felirat')}</h2>
      {toggle(t('Lyrics on the desktop', 'Felirat az asztalon'), !hidden, () => glow.toggleHidden())}
      {toggle(
        (s.big ? s.bigStyle === 10 : s.style === 36) ? t('Message history', 'Korábbi üzenetek') : t('Previous and next line', 'Előző és következő sor'),
        s.showNext, () => set({ showNext: !s.showNext }),
      )}
      {s.big && toggle(t('Show album when lyrics are missing', 'Albumborító, ha nincs dalszöveg'), s.coverOnly, () => set({ coverOnly: !s.coverOnly }))}
      {toggle(t('Dark background', 'Sötét háttér a szöveg mögött'), s.background, () => set({ background: !s.background }))}
      {toggle(t('Light pulse on the beat', 'Zene ritmusára reagáló fény'), s.beat, () => set({ beat: !s.beat }))}
      {toggle(t('Eco mode · about 30 FPS', 'Takarékos mód · kb. 30 FPS'), s.eco, () => set({ eco: !s.eco }))}

      <h2>{t('Text', 'Szöveg')}</h2>
      <select aria-label={t('Typeface','Betűtípus')} value={s.font} onChange={(e) => set({ font: Number(e.target.value) })}>
        {DATA.FONTS.map((name, i) => <option key={name} value={i}>{name}</option>)}
      </select>
      {slider(t('Size', 'Méret'), 'size', 24, 120, 2)}
      {slider(t('Weight', 'Vastagság'), 'weight', 400, 900, 100)}
      {slider(t('Opacity', 'Átlátszatlanság'), 'opacity', 20, 100, 1, '%')}

      <h2>{t('Position and timing', 'Hely és időzítés')}</h2>
      {!s.big && choices([t('Top', 'Fent'), t('Middle', 'Középen'), t('Bottom', 'Lent')], 'place')}
      <label htmlFor="timing-shift">{t('Fine timing adjustment', 'Finom időzítés')}<span>{s.shift >= 0 ? '+' : ''}{s.shift} ms</span></label>
      <input id="timing-shift" type="range" min={-10000} max={10000} step={50} value={s.shift}
        onChange={e => set({ shift: Number(e.target.value) })} />
      <div className="row">
        <button onClick={() => set({ shift: s.shift - 100 })}>{t('− Earlier', 'Előbb −')}</button>
        <button title={t('Reset timing','Időzítés visszaállítása')} onClick={() => set({ shift: 0 })}>{`${s.shift >= 0 ? '+' : ''}${(s.shift / 1000).toFixed(1)} s`}</button>
        <button onClick={() => set({ shift: s.shift + 100 })}>{t('Later +', 'Később +')}</button>
      </div>

      {s.big && <p className="note">{t('Background colors follow the album cover.', 'A háttér a borító színeit követi.')}</p>}
      <h2>{t('Colors', 'Színek')}</h2>
      <div className="row">
        {CORE.COLORS.map(([hu, en, c], i) => (
          <motion.button
            key={en}
            aria-label={t(en, hu)}
            title={t(en, hu)}
            className={s.color === i ? 'swatch on' : 'swatch'}
            style={{ background: c ? hex(c) : 'conic-gradient(#ff5f6d,#ffc24b,#6ee7a0,#45d4ff,#9b8cff,#ff6fd8,#ff5f6d)' }}
            whileHover={{ scale: 1.2 }}
            onClick={() => set({ color: i })}
          />
        ))}
        <input aria-label={t('Custom color','Egyéni szín')} type="color" value={hex(CORE.accent(s) || s.custom)}
          onChange={(e) => set({ custom: parseInt(e.target.value.slice(1), 16), color: CORE.COLORS.length })} />
      </div>

      {chat && <><h2>{t('Messages', 'Üzenetek')}</h2>
      {choices([t('Left', 'Balra'), t('Center', 'Középen'), t('Right', 'Jobbra')], 'align')}
      {choices([t('Quick', 'Gyors'), t('Smooth', 'Lágy'), t('Slow', 'Lassú')], 'motion')}
      {toggle(t('Accent color for messages', 'Kiemelőszín az üzenetekhez'), s.themed, () => set({ themed: !s.themed }))}</>}

      <h2>{t('Icon', 'Ikon')}</h2>
      <div className="row">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <motion.button key={i} whileHover={{ scale: 1.15 }} className={s.icon === i ? 'icon on' : 'icon'} onClick={() => set({ icon: i })}>
            <img src={`../../assets/icons/${i}.ico`} alt={`icon ${i + 1}`} />
          </motion.button>
        ))}
      </div>
      <div className="row"><button onClick={() => glow.reset()}>{t('⟲ Reset', '⟲ Alaphelyzet')}</button></div>
      <p className="note">
        {t('Lyrics: LRCLIB · Fonts: SIL Open Font License · Ctrl+Alt+Shift+H hides the lyrics · Ctrl+Alt+Shift+Q quits',
          'Dalszövegek: LRCLIB · Betűtípusok: SIL Open Font License · Ctrl+Alt+Shift+H: elrejtés · Ctrl+Alt+Shift+Q: kilépés')}
      </p>
    </motion.aside>
  );
}
