import type { BossEntry } from '@/lib/progress';

/** "Sol Invictus, the Sundered Flame" -> "Sol Invictus" and "Awakened Kraken" -> "Kraken", to fit a phone. */
export const bossTitle = (boss: BossEntry) => boss.display_name.split(',')[0].replace(/^Awakened /, '');
