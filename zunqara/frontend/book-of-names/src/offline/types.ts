import type { Attempt, Card, Choice, Completed, Entry } from '../api';

export type OfflineStep = {
  id: string;
  prompt: string;
  choices: Choice[];
  media: Card['media'];
  rule: 'collect' | 'choose' | 'correct';
  correct: string | null;
  hint: string | null;
};
export type LessonPackage = { attempt: Attempt; steps: OfflineStep[]; lease: string; expiresAt: string };
export type LessonAction = { stepId: string; expectedVersion: number } &
  ({ kind: 'answer'; choiceId: string } | { kind: 'reveal_hint' });
export type SyncBody = { lease: string; actions: LessonAction[]; completeVersion: number | null };
export type SyncReply = {
  attempt: Attempt;
  completion: Completed | null;
  outcomes: Array<'recorded' | 'correct' | 'retry' | 'hint'>;
};
export type Download = {
  packet: LessonPackage;
  entry: Entry;
  attempt: Attempt;
  actions: LessonAction[];
  completeVersion: number | null;
  pending: { key: string; body: SyncBody } | null;
  receipt: Completed | null;
};
