// Main story chapters, hand-copied from the game's data/model/MainStory.kt (CHAPTERS) and
// res/values/strings.xml (story_chapter_* / story_obj_*), game 2.1.1 (21fb8ad). Not in any
// vendored JSON. The save stores progress as `flags.story_chapter`, an index into this list
// (equal to its length once the story is finished), so order matters.
export type StoryChapter = { id: string; title: string; objective: string };

export const MAIN_STORY_CHAPTERS: StoryChapter[] = [
  { id: 'prologue', title: 'Prologue: The Expedition Corps', objective: 'Begin the story' },
  {
    id: 'landfall',
    title: 'Landfall',
    objective: 'Gather, cook shrimp, smelt a bronze bar and clear the Farm without dying',
  },
  { id: 'imp_cavern', title: 'Imp Cavern', objective: 'Clear Imp Cavern without dying' },
  { id: 'goblin_cave', title: 'Goblin Cave', objective: 'Clear Goblin Cave without dying' },
  { id: 'spider_den', title: 'Spider Den', objective: 'Clear Spider Den without dying' },
  { id: 'bandit_camp', title: 'Bandit Camp', objective: 'Clear Bandit Camp without dying' },
  { id: 'undead_crypt', title: 'Undead Crypt', objective: 'Clear Undead Crypt without dying' },
  { id: 'fortress_ruins', title: 'Fortress Ruins', objective: 'Clear Fortress Ruins without dying' },
  { id: 'orc_stronghold', title: 'Orc Stronghold', objective: 'Clear Orc Stronghold without dying' },
  { id: 'volcanic_depths', title: 'Volcanic Depths', objective: 'Clear Volcanic Depths without dying' },
  { id: 'dragon_lair', title: 'Dragon’s Lair', objective: 'Clear Dragon’s Lair without dying' },
  { id: 'infernal_stronghold', title: 'Infernal Stronghold', objective: 'Clear Infernal Stronghold without dying' },
  { id: 'ancient_temple', title: 'Ancient Temple', objective: 'Clear Ancient Temple without dying' },
  { id: 'kurzul', title: 'Kur’zul', objective: 'Defeat Kur’zul' },
];
