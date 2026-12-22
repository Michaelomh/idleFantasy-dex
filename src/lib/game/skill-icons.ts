const ICON_MODULES = import.meta.glob<{ default: string }>('@/assets/skill_*.png', { eager: true });

const SKILL_ICONS: Record<string, string> = {};
for (const [path, mod] of Object.entries(ICON_MODULES)) {
  const id = path.match(/skill_(.+)\.png$/)?.[1];
  if (id) SKILL_ICONS[id] = mod.default;
}

/**
 * Skills the icon pack has no art for. The game falls back to an emoji for these
 * (GameStrings.skillEmoji, game 2.3.8), so the dex draws the same emoji as an image.
 */
const EMOJI_FALLBACKS: Record<string, string> = { enchanting: '✨' };
const emojiIcon = (emoji: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><text x="16" y="26" font-size="26" text-anchor="middle">${emoji}</text></svg>`,
  )}`;

export function skillIcon(id: string): string | undefined {
  return SKILL_ICONS[id] ?? (EMOJI_FALLBACKS[id] ? emojiIcon(EMOJI_FALLBACKS[id]) : undefined);
}
