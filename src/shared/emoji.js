// Picks an emoji for a lyric word (English and Hungarian).
(function (g) {
// [emoji, English words, Hungarian word stems]
const MOODS = [
  ['❤️', 'baby darling crush love loved loving heart lover', 'szeret szerelem szerelm szív'], ['💔', 'alone leave left miss missing broken goodbye hurt pain lonely', 'törött fáj viszlát magány'],
  ['🌙', 'late dark sleep night nights midnight moon tonight', 'éj éjjel éjszak hold'], ['☀️', 'sun sunshine summer morning day', 'napfény nyár nyári reggel'],
  ['⭐', 'star stars sky heaven', 'csillag égbolt menny'], ['🔥', 'fire burn burning hot flame', 'tűz tüz ég lángol láng'],
  ['🌧️', 'rain raining storm', 'eső vihar'], ['❄️', 'cold snow ice winter', 'hideg hó tél jég'],
  ['😢', 'sorry alone tear cry crying tears sad', 'sír könny szomorú'], ['😊', 'good happy fun smile smiling happy laugh', 'mosoly boldog nevet'],
  ['💃', 'move body rhythm dance dancing party', 'tánc táncol buli'], ['🎵', 'song sing singing music sound', 'dal zene ének'],
  ['👀', 'saw watching face eyes eye see look watch', 'szem néz lát'], ['💋', 'kiss lips', 'csók ajak'], ['🤝', 'tight touch hold held holding hands hand', 'kéz fog ölel'],
  ['🚗', 'drive driving car road ride', 'autó út vezet'], ['🏠', 'home house', 'otthon ház haza'], ['💰', 'money cash rich gold', 'pénz gazdag arany'],
  ['🌊', 'sea ocean wave waves water river', 'tenger hullám víz folyó'], ['💭', 'dream dreams mind think', 'álom álm gondol'],
  ['⏳', 'time forever wait waiting', 'idő örök vár'], ['🏙️', 'city lights street town', 'város utca fény'],
  ['👑', 'king queen crown', 'király korona'], ['🕊️', 'free freedom fly flying', 'szabad repül'], ['💀', 'die dead death kill', 'halál meghal'],
  ['📞', 'call phone', 'hív telefon'], ['🌹', 'beautiful pretty rose roses flower flowers', 'rózsa virág'], ['🍷', 'drink wine drunk', 'bor iszik részeg'],
].map(([icon, en, hu]) => ({ icon, en: new Set(en.split(' ')), hu: hu.split(' ') }));
// Very short stems must match the whole word, or they would fire everywhere.
const emojiFor = (word) => {
  const w = word.toLowerCase().replace(/[^\p{L}]/gu, '');
  if (!w) return null;
  const hit = MOODS.find((m) => m.en.has(w)) || MOODS.find((m) => m.hu.some((h) => (h.length < 4 ? w === h : w.startsWith(h))));
  return hit ? hit.icon : null;
};

/** The cover (base64 BGRA, square) as a canvas plus two colors taken from it. */
function readCover(pixels) {
  const bytes = atob(pixels);
  const side = Math.round(Math.sqrt(bytes.length / 4));
  const image = g.ENGINE.canvas(side, side);
  const x = image.getContext('2d');
  const data = x.createImageData(side, side);
  const bins = new Map();
  for (let i = 0; i < side * side * 4; i += 4) {
    const c = [bytes.charCodeAt(i + 2), bytes.charCodeAt(i + 1), bytes.charCodeAt(i)];
    data.data.set([...c, 255], i);
    if (i % 64) continue;
    const key = c.map((v) => v >> 6).join();
    const bin = bins.get(key) || { sum: [0, 0, 0], n: 0, score: 0 };
    c.forEach((v, k) => { bin.sum[k] += v; });
    bin.n++;
    bin.score += 12 + Math.max(...c) - Math.min(...c); // colorful beats grey
    bins.set(key, bin);
  }
  x.putImageData(data, 0, 0);
  const best = [...bins.values()].sort((a, b) => b.score - a.score).map((b) => b.sum.map((v) => Math.round(v / b.n)));
  return { image, a: best[0], b: best[1] || shade(best[0], 0.5) };
}

const NAMES = [['Spotlight', 'Reflektor'], ['Poster', 'Plakát'], ['Vinyl', 'Bakelit'], ['Stream', 'Folyam'], ['Aurora', 'Sarki fény'],
  ['Emoji', 'Emojis'], ['Typewriter', 'Írógép'], ['Cascade', 'Zuhatag'], ['Warp', 'Űrutazás'], ['Glitch', 'Glitch'], ['Bubbles', 'Buborékok'], ["Cinema","Mozi"],
  ["Eclipse","Napfogyatkozás"],
  ["Synthwave","Szintihullám"],
  ["Editorial","Magazin"],
  ["Duet","Duett"],
  ["Prism","Prizma"],
  ["Polaroid","Fotókártya"],
  ["Kinetic stack","Szólépcső"],
  ["Spectrum","Spektrum"],
  ["Minimal","Minimalista"]];
g.BIG = { emojiFor, NAMES };
})(globalThis);
