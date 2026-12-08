import type { Mode } from './api';
import type { ChildInput } from './family-types';

export type Credentials = { login: string; password: string };
export type AccountProfile = {
  learnerId: string;
  mode: Mode;
  displayName: string;
  ageBand: ChildInput['ageBand'] | null;
  namesTheme: import('./lesson-scenes').Theme | null;
  avatarKey: string;
  publicId: string | null;
  linked: boolean;
  registered: boolean;
  email: string | null;
};
export type IncomingLink = { id: string; senderName: string; expiresAt: string };
export type OutgoingLink = {
  id: string;
  publicId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  expiresAt: string;
};
export type ProfileSection = 'family' | 'account';
export type ProfileStyle = 'paper' | 'garden' | 'platform';
