export type SectionId = 'lesson' | 'root' | 'practice';
export type AdultEntry = 'audio' | 'quotes' | 'calendar';
export type NameItem = {
  nameCode: string; title: string; ordinal: number; status: 'locked' | 'available' | 'started' | 'completed';
  revisionId: string | null; resumeRevisionId: string | null;
};
export type Catalog = { totalCount: number; completedCount: number; items: NameItem[] };
export type ReadingPosition = { sectionId: SectionId; paragraphIndex: number };
export type Passage = {
  anchor: string; sectionId: SectionId; paragraphIndex: number; text: string; sourceKey: string;
  sourceTitle: string; sourceUrl: string; editorialStatus: string;
};
export type SavedPassage = Passage & {
  nameCode: string; title: string; revisionId: string; sourceEdition: string; isCurrent: boolean; savedAt: string;
};
export type AudioProgress = {
  durationMs: number; positionMs: number; coveredMs: number; version: number; complete: boolean; ranges: Array<[number, number]>;
};
export type AdultLesson = {
  nameCode: string; title: string; ordinal: number; revisionId: string; sourceEdition: string;
  editorialStatus: string; isCurrent: boolean; arabic: string; translation: string; definition: string;
  sections: Array<{ id: SectionId; title: string; text: string; read: boolean }>; passages: Passage[];
  readCount: number; sectionCount: number; readyToComplete: boolean; isFavorite: boolean;
  practiceCompletedAt: string | null; readingPosition: ReadingPosition | null;
  completion: { nameCode: string; revisionId: string; completedAt: string; method: 'reading' | 'audio' } | null;
  audio: { id: string; url: string; mimeType: string; sha256: string; alt: string; durationMs: number } | null;
  audioProgress: AudioProgress | null;
};
export type AdultProfile = {
  displayName: string; timeZone: string; textScale: 'standard' | 'large' | 'extra-large'; soundEnabled: boolean;
};
export type Favorite = { nameCode: string; title: string; savedAt: string };
export type Quiz = { prompt: string; choices: Array<{ id: string; label: string }> };
export type QuizFeedback = { id: string; choiceId: string; correct: boolean; explanation: string; answeredAt: string };
export type QuizHistory = Omit<QuizFeedback, 'explanation'> & { nameCode: string; revisionId: string };
export type CalendarEvent = { kind: 'learned' | 'repeat'; date: string; nameCode: string; completedAt: string | null };
export type CalendarData = { timeZone: string; year: number; month: number; items: CalendarEvent[] };

