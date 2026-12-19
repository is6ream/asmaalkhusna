import type { Course } from './api';

export type LearningPlan = { activeCourse: Course | null; version: number; selection: 'default' | 'child' | 'parent' | 'none' };
export type Device = { deviceId: string; expiresAt: string };
export type ChildInput = { displayName: string; ageBand: '3-5' | '6-8' | '9-11'; avatarKey: string };
export type ServiceKind = 'review' | 'audio' | 'world' | 'home';
export type LessonRef = { activityId: string; revisionId: string };
export type PlaybackInput = { sha256: string; expectedVersion: number; positionMs: number;
  played: { startMs: number; endMs: number } | null };
export type ServiceRun = LessonRef & {
  id: string; title: string; kind: ServiceKind; status: 'pending' | 'active' | 'complete' | 'cancelled';
  version: number; assigned: boolean; dueDate: string | null; completedAt: string | null; sourceAttemptId: string | null;
  homePrompt: string | null; confirmedByParent: boolean; createdAt?: string | null;
  audio: { url: string; sha256: string; durationMs: number; alt: string } | null;
  playback: { positionMs: number; ranges: Array<[number, number]>; coveredMs: number; complete: boolean } | null;
};
export type ServicePage = { items: ServiceRun[]; completedCounts: Record<ServiceKind, number>; nextOffset: number | null };
export type InboxSettings = { lessons: boolean; services: boolean };
export type InboxItem = { id: string; learnerId: string; title: string; category: 'lesson' | 'service'; recordedAt: string; read: boolean };
export const serviceNames: Record<ServiceKind, string> = {
  review: 'Повторение', audio: 'Аудиоистория', world: 'Мир и награды', home: 'Практика дома',
};
