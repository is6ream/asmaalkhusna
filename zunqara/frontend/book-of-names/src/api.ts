import type { AdultLesson, AdultProfile, AudioProgress, CalendarData, CalendarEvent, Catalog, Favorite,
  Quiz, QuizFeedback, QuizHistory, ReadingPosition, SavedPassage, SectionId } from './adult-types';
import type { AccountProfile, Credentials, IncomingLink, OutgoingLink } from './account-types';
import type { LessonPackage, SyncBody, SyncReply } from './offline/types';
import type { ChildInput, Device, InboxItem, InboxSettings, LearningPlan, LessonRef, PlaybackInput,
  ServiceKind, ServicePage, ServiceRun } from './family-types';
export type Mode = 'adult' | 'child';
export type Session = {
  accessToken: string;
  mode: Mode;
  learnerId: string;
  deviceId: string;
  expiresAt: string;
};
export type Family = { id: string; timeZone: string };
export type Child = ChildInput & { id: string; familyId: string; canPair: boolean;
  namesTheme: import('./lesson-scenes').Theme | null; namesPeopleAllowed: boolean; bookOfNamesAllowed: boolean };
export type Course = {
  courseId: string; code: string; releaseId: string; title: string; unitCount: number; firstLessonTitle?: string | null;
};
export type Lesson = {
  activityId: string;
  revisionId: string;
  ordinal: number;
  title: string;
  code: string;
};
export type Assignment = {
  id: string;
  title: string;
  activityId: string;
  revisionId: string;
  fulfilledByAttemptId: string | null;
  fulfilledAt?: string | null;
  resumeAttemptId?: string | null;
  createdAt?: string | null;
  status: 'pending' | 'in_progress' | 'fulfilled' | 'cancelled';
  version: number;
  dueDate: string | null;
};
export type Progress = {
  course: Course;
  completedCount: number;
  availableCount: number;
  units: Array<{ lesson: Lesson; status: 'available' | 'started' | 'completed';
    collection?: { found: number; total: number } | null }>;
};
export type NextAction =
  | { kind: 'lesson'; lesson: Lesson }
  | { kind: 'assignment'; lesson: Lesson; assignmentId: string }
  | { kind: 'resume'; lesson: Lesson; attemptId: string };
export type Entry = {
  plan: LearningPlan;
  nextAction: NextAction | null;
  progress: Progress | null;
  assignments: Assignment[];
  assignmentHistory?: Assignment[];
};
export type Choice = { id: string; label: string };
export type Media = { url: string; mimeType: string; alt: string; credit?: string | null; licenseUrl?: string | null };
export type Card = { title: string; text: string; media: Media[] };
export type Attempt = {
  id: string;
  learnerId: string;
  assignmentId: string | null;
  revisionId: string;
  cards: Card[];
  version: number;
  stepIndex: number;
  stepCount: number;
  state: 'active' | 'ready' | 'completed';
  shownHint: string | null;
  currentStep: {
    id: string;
    prompt: string;
    choices: Choice[];
    selectedChoiceIds: string[];
    hintAvailable: boolean;
    media?: Media[];
  } | null;
};
export type Completed = {
  firstCredit: boolean;
  assignmentFulfilled: boolean;
  awardKey: string | null;
  nextLesson: Lesson | null;
  attemptId: string;
  courseComplete: boolean;
};
export type Report = {
  newLessonCount: number;
  fromDate: string;
  throughDate: string;
  asOf: string;
  timeZone: string;
  lessonAttemptCount: number;
  serviceSessionCount: number;
  homePracticeCount: number;
  items: Array<{
    id: string;
    category: 'lesson' | 'service' | 'home';
    activityId?: string;
    title: string;
    recordedAt: string;
    source: 'parent_assignment' | 'self' | 'guardian_mark';
    repeat: boolean;
    serviceKind: ServiceKind | null;
    serviceTitle?: string | null;
    answers: Array<{ stepId: string; label: string; choiceLabel: string; assisted: boolean }>;
  }>;
  nextCursor: string | null;
};

const sessionKey = 'zungara.book.session';
const guestKey = 'zungara.book.guest.';
const deviceKey = 'zungara.book.device';
const childDeviceKey = deviceKey + '.child';

export function readSession(): Session | null {
  try {
    const stored = parseSession(sessionStorage.getItem(sessionKey));
    if (stored) {
      if (stored.mode === 'child' && stored.deviceId) {
        try {
          if (!localStorage.getItem(childDeviceKey)) localStorage.setItem(childDeviceKey, stored.deviceId);
        } catch { /* The active tab can still use its existing session. */ }
      }
      return stored;
    }
  } catch {
    // Browser settings may disable local storage.
  }
  return null;
}

function parseSession(raw: string | null): Session | null {
  const stored = JSON.parse(raw ?? 'null') as Session | null;
  return stored?.accessToken && ['adult', 'child'].includes(stored.mode) && Date.parse(stored.expiresAt) > Date.now() ? stored : null;
}

export function readGuest(mode: Mode): Session | null {
  try { return parseSession(localStorage.getItem(guestKey + mode)); }
  catch { return null; }
}

export function saveGuest(session: Session) {
  try { localStorage.setItem(guestKey + session.mode, JSON.stringify(session)); }
  catch { /* The active tab can still use the session. */ }
}

export function forgetGuest(session: Session) {
  try {
    if (readGuest(session.mode)?.accessToken === session.accessToken) localStorage.removeItem(guestKey + session.mode);
  } catch { /* The current session is cleared separately. */ }
}

export function saveSession(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // The current tab can still use its in-memory session.
  }
}

let ephemeralDevice: string | undefined;
function deviceId(mode: Mode) {
  try {
    if (mode === 'child') {
      const id = localStorage.getItem(childDeviceKey) ?? sessionStorage.getItem(deviceKey) ?? crypto.randomUUID();
      localStorage.setItem(childDeviceKey, id);
      return id;
    }
    const id = sessionStorage.getItem(deviceKey) ?? crypto.randomUUID();
    sessionStorage.setItem(deviceKey, id);
    return id;
  } catch {
    return ephemeralDevice ??= crypto.randomUUID();
  }
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export const isEditionWithdrawn = (error: unknown) =>
  error instanceof ApiError && error.code === 'adult_edition_withdrawn';

const errorMessages: Record<string, string> = {
  adult_edition_withdrawn: 'Эта редакция урока снята с публикации.',
  unauthorized: 'Сессия истекла. Войдите снова.',
  invalid_credentials: 'Проверьте почту и пароль.',
  invalid_pairing: 'Код недействителен. Попросите родителя выдать новый.',
  pairing_expired: 'Срок действия кода истёк. Попросите новый код.',
  assignment_active: 'У этого ребёнка уже есть такое задание.',
  assignment_closed: 'Задание уже закрыто. Обновите карту.',
  parent_course_selected: 'Курс для тебя уже выбрала семья.',
  service_active: 'У этого ребёнка уже есть такое занятие. Откройте его в списке заданий.',
  lesson_credit_required: 'Для этого занятия сначала нужно пройти урок.',
  review_evidence_required: 'Для зачёта повторения завершите новую попытку.',
  service_not_ready: 'Дослушайте запись целиком, чтобы завершить занятие.',
  version_conflict: 'Прогресс изменился. Откройте сохранённую попытку с карты.',
  offline_lease_expired: 'Срок скачанного урока истёк. Подключись к интернету, чтобы обновить его.',
  forbidden: 'Это действие доступно в другом режиме.',
  not_found: 'Запись недоступна для выбранного профиля.',
  already_registered: 'У этого профиля уже есть аккаунт. Войдите с его почтой и паролем.',
  email_in_use: 'Не удалось зарегистрировать этот адрес. Проверьте почту или войдите в свой аккаунт.',
  link_closed: 'Эта заявка уже закрыта. Обновите список.',
  independent_child: 'У ребёнка свой профиль. Доступ к занятиям работает через его устройство или аккаунт.',
};

function problem(status: number, code: string, context: string) {
  if (status === 401 && ['/sessions/adult', '/sessions/child/account'].includes(context)) return 'Проверьте почту и пароль.';
  if ([401, 404, 409, 422].includes(status) && context === '/sessions/child') {
    return 'Проверьте код. Если он уже использован или истёк, попросите родителя выдать новый.';
  }
  return errorMessages[code] ??
    (status === 429 ? 'Слишком много попыток. Попробуйте чуть позже.' : status < 500 && status !== 0
      ? 'Не удалось выполнить действие. Проверьте данные и попробуйте ещё раз.'
      : 'Пока нет связи с сервером. Попробуйте ещё раз.');
}

async function request<T>(path: string, options: {
  method?: string; token?: string; body?: object; key?: string; signal?: AbortSignal;
} = {}): Promise<T> {
  const { method = 'GET', token, body, key, signal } = options;
  const headers = new Headers({ Accept: 'application/json' });
  if (token) {
    headers.set('Authorization', 'Bearer ' + token);
    if (!__PLATFORM__) headers.set('X-Zungara-App', 'book-of-names');
  }
  if (body) headers.set('Content-Type', 'application/json');
  if (key) headers.set('Idempotency-Key', key);
  const deadline = AbortSignal.timeout(12_000);
  let response: Response;
  try {
    response = await fetch('/api/v1' + path, {
      method, headers, body: body && JSON.stringify(body), cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'network', problem(0, 'network', path));
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { code?: string } | null;
    const code = payload?.code ?? 'http_error';
    throw new ApiError(response.status, code, problem(response.status, code, path));
  }
  if (response.status === 204 || response.status === 202) return undefined as T;
  return response.json() as Promise<T>;
}

export function signIn(mode: Mode, credentials: Credentials | { code: string }) {
  const path = mode === 'child' && 'login' in credentials ? '/sessions/child/account' : '/sessions/' + mode;
  return request<Session>(path, { method: 'POST', body: { ...credentials, deviceId: deviceId(mode) } });
}

export function startGuest(mode: Mode) {
  return request<Session>('/sessions/guest', { method: 'POST', body: { mode, deviceId: deviceId(mode) } });
}

function adultRevision(name: string, revision?: string) {
  const base = '/me/adult/names/' + encodeURIComponent(name);
  return revision ? base + '/revisions/' + encodeURIComponent(revision) : base;
}
const lessonPath = (lesson: Pick<AdultLesson, 'nameCode' | 'revisionId'>) => adultRevision(lesson.nameCode, lesson.revisionId);
const quotePath = (lesson: Pick<AdultLesson, 'nameCode' | 'revisionId'>, anchor: string) =>
  lessonPath(lesson) + '/passages/' + encodeURIComponent(anchor) + '/saved';

function queryString(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) search.set(key, String(value));
  return search.size ? '?' + search.toString() : '';
}

export function apiFor(session: Session) {
  const token = session.accessToken;
  // An ambiguous response can be retried with the exact same request identity.
  const awaitingConfirmation = new Map<string, string>();
  const get = <T>(path: string, signal?: AbortSignal) => request<T>(path, { token, signal });
  const write = async <T>(path: string, body: object, method = 'POST') => {
    const operation = JSON.stringify([method, path, body]);
    const key = awaitingConfirmation.get(operation) ?? crypto.randomUUID();
    awaitingConfirmation.set(operation, key);
    try {
      const data = await request<T>(path, { token, method, body, key });
      awaitingConfirmation.delete(operation);
      return data;
    } catch (error) {
      if (error instanceof ApiError && error.status > 0 && error.status < 500) awaitingConfirmation.delete(operation);
      throw error;
    }
  };
  const put = <T>(path: string, body?: object) => request<T>(path, { token, method: 'PUT', body });
  const remove = (path: string) => request<void>(path, { token, method: 'DELETE' });
  return {
    game: {get, write, remove, sync:<T>(path:string, body:object, key:string) => request<T>(path,{method:'POST',token,body,key})},
    account: (signal?: AbortSignal) => get<AccountProfile>('/me/account', signal),
    register: (credentials: Credentials) => put<AccountProfile>('/me/account', credentials),
    setNamesTheme: (theme: import('./lesson-scenes').Theme) => put<AccountProfile>('/me/names-theme', { theme }),
    editOwnChild: (profile: ChildInput) => put<AccountProfile>('/me/child-profile', profile),
    receivedLinks: (signal?: AbortSignal) => get<IncomingLink[]>('/me/family-link-requests', signal),
    decideLink: (id: string, accept: boolean) => put<void>('/me/family-link-requests/' + id, { accept }),
    adultCatalog: (signal?: AbortSignal) => get<Catalog>('/me/adult/names', signal),
    adultLesson: (name: string, revision?: string) => get<AdultLesson>(adultRevision(name, revision)),
    adultProfile: (signal?: AbortSignal) => get<AdultProfile>('/me/adult/profile', signal),
    saveAdultProfile: (profile: AdultProfile) => put<AdultProfile>('/me/adult/profile', profile),
    markSection: (lesson: AdultLesson, section: SectionId) =>
      put<AdultLesson>(lessonPath(lesson) + '/sections/' + section + '/read'),
    markPractice: (lesson: AdultLesson) => put<{ completedAt: string }>(lessonPath(lesson) + '/practice'),
    savePosition: (lesson: AdultLesson, position: ReadingPosition) =>
      put<ReadingPosition>(lessonPath(lesson) + '/position', position),
    finishAdult: (lesson: AdultLesson) => put<AdultLesson['completion']>(lessonPath(lesson) + '/completion'),
    adultQuotes: (signal?: AbortSignal) => get<SavedPassage[]>('/me/adult/quotes', signal),
    saveQuote: (lesson: AdultLesson, anchor: string) => put<SavedPassage>(quotePath(lesson, anchor)),
    removeQuote: (quote: SavedPassage) => remove(quotePath(quote, quote.anchor)),
    adultFavorites: (signal?: AbortSignal) => get<Favorite[]>('/me/adult/favorites', signal),
    favorite: (lesson: AdultLesson, saved: boolean) => {
      const path = adultRevision(lesson.nameCode) + '/favorite';
      return saved ? put<void>(path) : remove(path);
    },
    quiz: (lesson: AdultLesson) => get<Quiz>(lessonPath(lesson) + '/quiz'),
    quizHistory: () => get<QuizHistory[]>('/me/adult/quiz-attempts'),
    answerAdult: (lesson: AdultLesson, choiceId: string, reviewDate: string | null) =>
      write<QuizFeedback>(lessonPath(lesson) + '/quiz/answers', { choiceId, reviewDate }),
    adultCalendar: (year: number, month: number, signal?: AbortSignal) =>
      get<CalendarData>('/me/adult/calendar?year=' + year + '&month=' + month, signal),
    scheduleReview: (day: string, name: string) =>
      put<CalendarEvent>('/me/adult/calendar/' + day + '/repeat/' + encodeURIComponent(name)),
    saveAudio: (lesson: AdultLesson, body: { sha256: string; expectedVersion: number; positionMs: number;
      played: { startMs: number; endMs: number } | null }, key?: string) => {
      const path = lessonPath(lesson) + '/audio-progress';
      return key ? request<AudioProgress>(path, { method: 'PUT', body, token, key }) :
        write<AudioProgress>(path, body, 'PUT');
    },
    logout: () => request<void>('/sessions/current', { token, method: 'DELETE' }),
    families: (signal?: AbortSignal) => get<Family[]>('/families', signal),
    family: (timeZone: string) => write<Family>('/families', { timeZone }),
    familyLinks: (familyId: string, signal?: AbortSignal) =>
      get<OutgoingLink[]>(`/families/${familyId}/link-requests`, signal),
    requestLink: (familyId: string, publicId: string, senderName: string) =>
      request<void>(`/families/${familyId}/link-requests`, { method: 'POST', token, body: { publicId, senderName } }),
    cancelLink: (familyId: string, id: string) => remove(`/families/${familyId}/link-requests/${id}`),
    children: (familyId: string, signal?: AbortSignal) => get<Child[]>(`/families/${familyId}/children`, signal),
    setChildBookAccess: (childId: string, bookOfNamesAllowed: boolean) =>
      put<Pick<Child, 'bookOfNamesAllowed'>>(`/children/${childId}/book-of-names-access`, { bookOfNamesAllowed }),
    setChildNamesIllustrations: (childId: string, namesPeopleAllowed: boolean) =>
      put<Pick<Child, 'namesPeopleAllowed'>>(`/children/${childId}/names-illustrations`, { namesPeopleAllowed }),
    addChild: (familyId: string, displayName: string, ageBand: Child['ageBand'], avatarKey = 'bird') =>
      write<Child>(`/families/${familyId}/children`, { displayName, ageBand, avatarKey }),
    editChild: (childId: string, body: ChildInput) => write<Child>(`/children/${childId}/profile`, body, 'PUT'),
    devices: (childId: string, signal?: AbortSignal) => get<Device[]>(`/children/${childId}/devices`, signal),
    revokeDevice: (childId: string, deviceId: string) => remove(`/children/${childId}/devices/${deviceId}`),
    courses: (signal?: AbortSignal) => get<Course[]>('/catalog/courses', signal),
    lessons: (releaseId: string, signal?: AbortSignal) => get<Lesson[]>(`/catalog/releases/${releaseId}/lessons`, signal),
    learningPlan: (childId: string, signal?: AbortSignal) => get<LearningPlan>(`/children/${childId}/learning-plan`, signal),
    selectCourse: (childId: string, courseId: string, expectedVersion: number) =>
      write<LearningPlan>(`/children/${childId}/learning-plan`, { courseId, expectedVersion }, 'PUT'),
    selectOwnCourse: (courseId: string, expectedVersion: number) =>
      write<LearningPlan>('/me/learning-plan', { courseId, expectedVersion }, 'PUT'),
    assign: (childId: string, lesson: Lesson, dueDate: string | null = null) =>
      write<Assignment>(`/children/${childId}/assignments`,
        { activityId: lesson.activityId, revisionId: lesson.revisionId, dueDate }),
    cancelAssignment: (assignment: Assignment) =>
      write<Assignment>(`/assignments/${assignment.id}/cancel`, { expectedVersion: assignment.version }),
    assignments: (childId: string, signal?: AbortSignal, cursor?: string) =>
      get<{ items: Assignment[]; nextCursor: string | null }>(`/children/${childId}/assignments` + queryString({ cursor }), signal),
    progress: (childId: string, courseId: string, signal?: AbortSignal) =>
      get<Progress>(`/children/${childId}/courses/${courseId}/progress`, signal),
    report: (childId: string, signal?: AbortSignal, throughDate?: string, cursor?: string) =>
      get<Report>(`/children/${childId}/reports/week` + queryString({ throughDate, cursor }), signal),
    serviceReport: (childId: string, signal?: AbortSignal, filters: { courseId?: string; kind?: ServiceKind;
      startDate?: string; through?: string; offset?: number } = {}) =>
      get<ServicePage>(`/children/${childId}/services` + queryString(filters), signal),
    assignService: (childId: string, lesson: LessonRef, kind: ServiceKind, dueDate: string | null) =>
      write<ServiceRun>(`/children/${childId}/services/assignments`, { activityId: lesson.activityId,
        revisionId: lesson.revisionId, kind, dueDate }),
    cancelService: (childId: string, run: ServiceRun) =>
      write<ServiceRun>(`/children/${childId}/services/assignments/${run.id}/cancel`, { expectedVersion: run.version }, 'PUT'),
    confirmHome: (childId: string, lesson: LessonRef, assignmentId: string | null) =>
      write<ServiceRun>(`/children/${childId}/services/home-practice`,
        { activityId: lesson.activityId, revisionId: lesson.revisionId, assignmentId }),
    childServices: (signal?: AbortSignal) => get<ServiceRun[]>('/me/services', signal),
    childServiceHistory: (signal?: AbortSignal) => get<ServiceRun[]>('/me/services?history=true&limit=20', signal),
    startService: (lesson: LessonRef, kind: ServiceKind, assignmentId: string | null) =>
      write<ServiceRun>('/me/services/sessions', { activityId: lesson.activityId, revisionId: lesson.revisionId, kind, assignmentId }),
    serviceAudio: (run: ServiceRun, body: PlaybackInput) =>
      write<ServiceRun>(`/me/services/sessions/${run.id}/audio`, body, 'PUT'),
    finishService: (run: ServiceRun, attemptId: string | null) =>
      write<ServiceRun>(`/me/services/sessions/${run.id}/complete`, { expectedVersion: run.version, attemptId }, 'PUT'),
    inbox: (familyId: string, signal?: AbortSignal) => get<InboxItem[]>(`/families/${familyId}/notifications`, signal),
    inboxSettings: (familyId: string, signal?: AbortSignal) =>
      get<InboxSettings>(`/families/${familyId}/notifications/settings`, signal),
    updateInbox: (familyId: string, body: InboxSettings) => put<InboxSettings>(`/families/${familyId}/notifications/settings`, body),
    readNotice: (familyId: string, item: InboxItem) => put<void>(`/families/${familyId}/notifications/${item.category}/${item.id}/read`),
    pairing: (childId: string) => request<{ code: string; expiresAt: string }>(
      `/children/${childId}/pairings`, { token, method: 'POST' }),
    entry: (signal?: AbortSignal) => get<Entry>('/me/learning-entry', signal),
    attempt: (id: string, signal?: AbortSignal) => get<Attempt>(`/me/attempts/${id}`, signal),
    downloadAttempt: (id: string) => get<LessonPackage>(`/me/attempts/${id}/offline`),
    syncAttempt: (id: string, body: SyncBody, key: string) =>
      request<SyncReply>(`/me/attempts/${id}/sync`, { token, method: 'POST', key, body }),
    start: (lesson: Lesson, assignmentId: string | null) =>
      write<Attempt>('/me/attempts', { activityId: lesson.activityId, revisionId: lesson.revisionId, assignmentId }),
    action: (attempt: Attempt, stepId: string, choiceId?: string) =>
      write<{ outcome: 'recorded' | 'correct' | 'retry' | 'hint'; message: string; attempt: Attempt }>(
        `/me/attempts/${attempt.id}/actions`, {
          expectedVersion: attempt.version, stepId,
          ...(choiceId ? { kind: 'answer', choiceId } : { kind: 'reveal_hint' }),
        }),
    complete: (attempt: Attempt) =>
      write<Completed>(`/me/attempts/${attempt.id}/complete`, { expectedVersion: attempt.version }),
  };
}

export type Api = ReturnType<typeof apiFor>;
