import type { Attempt } from '../api';
import type { Download, LessonAction, LessonPackage } from './types';

export function awaitingSync(saved: Download) {
  return !!(saved.pending || saved.actions.length || saved.completeVersion !== null);
}

// An expired lease can still have unsent answers. Sync them before switching to online writes.
export function localAnswersAvailable(saved: Download | undefined, online: boolean) {
  return saved && (!online || Date.parse(saved.packet.expiresAt) > Date.now() || awaitingSync(saved));
}

export function wantsCompletion(saved: Download) {
  return saved.completeVersion !== null || saved.pending?.body.completeVersion != null;
}

function stepView(packet: LessonPackage, index: number, selectedChoiceIds: string[] = []) {
  const step = packet.steps[index];
  if (!step) return null;
  return { id: step.id, prompt: step.prompt, choices: step.choices, media: step.media, hintAvailable: !!step.hint, selectedChoiceIds };
}

export function checkCurrent(saved: Download | undefined, visible: Attempt) {
  if (!saved || saved.attempt.id !== visible.id || saved.attempt.version !== visible.version) {
    throw new Error('Урок изменился в другой вкладке. Открой его снова с карты.');
  }
  if (Date.parse(saved.packet.expiresAt) <= Date.now()) {
    throw new Error('Срок скачанного урока истёк. Подключись к интернету, чтобы продолжить урок.');
  }
  if (saved.actions.length >= 100) throw new Error('Подключись к интернету, чтобы сохранить ответы и продолжить.');
  return saved;
}

// The API replays and validates every saved answer against its original edition.
export function recordAnswer(saved: Download, command: LessonAction): Download {
  const { attempt, packet } = saved;
  const step = packet.steps[attempt.stepIndex];
  const current = attempt.currentStep;
  if (attempt.state !== 'active' || !current || !step || step.id !== command.stepId) {
    throw new Error('Открой текущее упражнение с карты.');
  }
  let advance = false;
  let selected = current.selectedChoiceIds;
  let shownHint = attempt.shownHint;
  if (command.kind === 'reveal_hint') {
    if (!step.hint) throw new Error('У этого задания нет подсказки.');
    shownHint = step.hint;
  } else {
    if (!current.choices.some(item => item.id === command.choiceId)) throw new Error('Этот ответ недоступен.');
    if (step.rule === 'collect') {
      if (selected.includes(command.choiceId)) throw new Error('Эта находка уже открыта.');
      selected = [...selected, command.choiceId];
      advance = selected.length === current.choices.length;
    } else if (step.rule === 'choose' || command.choiceId === step.correct) advance = true;
    else shownHint = step.hint ?? shownHint;
  }
  const stepIndex = attempt.stepIndex + Number(advance);
  const next = stepView(packet, stepIndex, advance ? [] : selected);
  return {
    ...saved, actions: [...saved.actions, command],
    attempt: { ...attempt, version: attempt.version + 1, stepIndex, currentStep: next,
      state: next ? 'active' : 'ready', shownHint: advance ? null : shownHint },
  };
}

export function beginBatch(saved: Download): Download {
  if (saved.pending || (!saved.actions.length && saved.completeVersion === null)) return saved;
  return { ...saved, actions: [], completeVersion: null, pending: {
    key: crypto.randomUUID(),
    body: { lease: saved.packet.lease, actions: saved.actions, completeVersion: saved.completeVersion },
  } };
}
