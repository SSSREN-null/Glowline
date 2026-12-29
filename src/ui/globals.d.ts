// The drawing engine and data are plain scripts loaded before the React bundle.
interface Settings {
  english: boolean; favorites: bigint; motion: number; themed: boolean; align: number; style: number; color: number;
  place: number; size: number; shift: number; showNext: boolean; beat: boolean; eco: boolean; font: number;
  background: boolean; weight: number; opacity: number; custom: number; icon: number; big: boolean; bigStyle: number; bigFavorites: number; displayId: number; coverOnly: boolean;
}
interface Line { ms: number; text: string; onsets?: number[] }
interface GlowState {
  kind: string;
  displays?: { id: number; label: string; width: number; height: number; primary: boolean }[];
  settings: Settings; hidden: boolean; lines: Line[]; status: string; track: string; local: boolean;
  song: { artKey?: number; title: string; artist: string; album: string; apple: boolean; cover: string | null; portrait: { id: string; pixels: string } | null };
  screenPosition?: number; playbackRate?: number;
  position: number; correction: number; updatedAt: number; duration: number; playing: boolean; captionOnly: boolean;
}
declare const glow: {
  menuArt(key: number): Promise<string | null>;
  state(): Promise<GlowState>; onState(fn: (s: GlowState) => void): void; onLevel(fn: (value: number) => void): void; change(patch: Partial<Settings>): void;
  reset(): void; toggleHidden(): void; hideMenu(): void; media(code: number): void; profile(): void;
  minimize(): void; maximize(): void; onMaximized(fn: (on: boolean) => void): void;
  retryLyrics(key: string): void;
  lrc(text: string, trackKey: string): Promise<boolean>;
};
declare const DATA: { STYLES: string[]; FONTS: string[]; KINDS: string[]; NOTES: string[]; SAMPLES: string[]; TINTS: [number, number][]; EN: Record<string, string> };
declare const CORE: {
  playbackPosition(s: GlowState, at: number): number;
  isBigScreen(s: GlowState): boolean;
  styleMatches(query: string, labels: string[]): boolean;
  COLORS: [string, string, number][]; accent(s: Settings): number; gallery(filter: number, favorites: bigint): number[];
  phrasePages(words: string[], duration: number): number[];
  bubblePage(words: string[], word: number): { start: number; end: number };
  bubbleTyping(lines: Line[], line: number, now: number, playing: boolean): boolean;
  fastCue(lines: Line[], index: number, singleWord: boolean, end?: number): boolean;
  cueEnd(lines: Line[], index: number, end: number): number;
  screenCue(lines: Line[], now: number, end: number, chat: boolean, playing: boolean):
    { line: number; word: number; wordMs: number; typing: boolean; delay: number };
  albumPalette(rgba: Uint8ClampedArray, size: number): number[][];
  artSide(pixels: string | null): number;
  lyricAt(lines: Line[], now: number): { line: number; word: number };
  wordProgress(text: string, start: number, next: number, now: number): number[];
};
declare const ENGINE: any;
declare const STYLE: any;
declare const CHAT: any;
declare const SCENE: any;
declare const BIG: { NAMES: [string, string][]; emojiFor(word: string): string | null };
