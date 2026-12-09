import type { ServiceKind } from './family-types';

export type FamilyKind = 'lesson' | ServiceKind;
export const familyActivity = {
  lesson: { verb: 'Изучи имя', prompt: 'Давай познакомимся с именем', detail: 'Послушай историю и пройди две игры.', start: 'Начать урок' },
  review: { verb: 'Повтори имя', prompt: 'Давай вспомним имя', detail: 'Выбери ответы на вопросы об этом имени.', start: 'Начать повторение' },
  audio: { verb: 'Послушай историю', prompt: 'Давай послушаем историю', detail: 'Включи запись и послушай её до конца.', start: 'Слушать историю' },
  world: { verb: 'Прогуляйся по карте', prompt: 'Давай заглянем на карту', detail: 'Вспомни, что открылось после урока.', start: 'Начать прогулку' },
  home: { verb: 'Поговори с семьёй', prompt: 'Давай вспомним урок вместе', detail: 'Открой задание и обсуди его дома.', start: 'Открыть задание' },
} satisfies Record<FamilyKind, { verb: string; prompt: string; detail: string; start: string }>;
