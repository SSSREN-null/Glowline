export const tr = (english: boolean, en: string, hu: string) => (english ? en : hu);
/** Translates a Hungarian string from the style data. */
export const word = (english: boolean, hu: string) => (english ? DATA.EN[hu] ?? hu : hu);
export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
