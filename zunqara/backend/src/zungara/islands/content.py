"""The pilot is bundled with the service. An edition key pins every open session."""

from zungara.learning.infrastructure.media import audio_reply

EDITION = "ar-rahman.islands.1"
INTRO = {
    "arabic": "الرَّحْمَٰنُ",
    "title": "Ар-Рахман",
    "meaning": "Милостивый",
    "explanation": "Аллах милостив ко всем. Он даёт нам еду, воздух и солнышко.",
}
DUA = {
    "default": "translation",
    "translation": "О Милостивый в этом мире и в мире вечном, Милосердный в обоих! Ты даруешь их блага тому, кому пожелаешь, и лишаешь их того, кого пожелаешь. Помилуй меня так, чтобы Твоей милости мне было достаточно и я не нуждался в милости никого, кроме Тебя.",
    "arabic": "رحمنُ الدنيا والآخرةِ ورحيمُهما، تعطيهما من تشاءُ، وتمنعُ منهما من تشاءُ، ارحمْني رحمةً تُغنيني بها عن رحمةِ مَن سواك",
    "transcription": "Рахма́ну-д-дунья́ валь-а́хирати ва рахи́мухума́. Ту‘ты́хима́ ман таша́’, ва тамна‘у минхума́ ман таша́’. Ирха́мни́ ра́хматан тугни́ни́ биха́ ‘ан ра́хмати ман сива́к.",
    "source": "Сахих ат-таргиб · № 1821",
    "fragment": True,
    "audio": {"translation": "dua-ru", "arabic": "dua-ar", "transcription": "dua-ar"},
}
STORY = (
    "intro",
    "boat",
    "rain",
    "shells",
    "path",
    "apple",
    "bridge",
    "arches",
    "care",
    "recall",
    "gratitude",
    "dua",
)
QUIZ = ("sound", "meaning", "mercy")
TRACKS = {"lesson": STORY + QUIZ, "practice": QUIZ, "review": QUIZ[:2]}
PROMPTS = {
    "intro": "Ар-Рахман. Милостивый",
    "boat": "Выбери кораблик",
    "rain": "Послушай дождь",
    "shells": "Где звучит имя Аллаха?",
    "path": "Нарисуй путь по воде",
    "apple": "Что означает имя Ар-Рахман?",
    "bridge": "Проплыви под мостом",
    "arches": "К кому милостив Ар-Рахман?",
    "care": "Что поможет согреться?",
    "recall": "Какое имя Аллаха означает «Милостивый»?",
    "gratitude": "За что ты хочешь поблагодарить Аллаха?",
    "dua": "Фрагмент дуа из хадиса",
    "sound": "Где звучит имя Аллаха?",
    "meaning": "Что значит Ар-Рахман?",
    "mercy": "К кому милостив Ар-Рахман?",
}
CHOICES = {
    "boat": {"teal": "Бирюзовая", "amber": "Янтарная"},
    "path": {"left": "Слева", "right": "Справа"},
    "shells": {"name": "Ар-Рахман", "rain": "Дождь"},
    "apple": {"brave": "Смелый", "merciful": "Милостивый"},
    "arches": {"everyone": "Ко всем", "humans": "Только к людям"},
    "care": {"plaid": "Плед", "ribbon": "Лента"},
    "gratitude": {"mom": "Маму", "toy": "Игрушку", "food": "Еду", "sun": "Солнце", "skip": "Пропустить"},
}
CORRECT = {"shells": "name", "apple": "merciful", "arches": "everyone", "care": "plaid"}
for skill, scene in zip(QUIZ, ("shells", "apple", "arches")):
    CHOICES[skill] = CHOICES[scene]
    CORRECT[skill] = CORRECT[scene]


def hint(scene, people):
    if scene in ("mercy", "arches"):
        return "Вспомни, как кошка согрела котят." if people else "Вспомни, как дождик полил яблоню."
    if scene in ("sound", "shells"):
        return "Послушай имя ещё раз."
    if scene == "care":
        return "Что из этого тёплое?"
    return "Вспомни, что значит имя Ар-Рахман."


def material(people):
    variants = (
        {"bridge": "kittens", "care": "adam", "recall": "hug"}
        if people
        else {"bridge": "apple-tree", "care": "blanket", "recall": "bedtime"}
    )
    return {
        "edition": EDITION,
        "format": 1,
        "name": INTRO,
        "dua": DUA,
        "tracks": TRACKS,
        "scenes": [
            {
                "id": k,
                "prompt": v,
                "artwork": variants.get(k, k),
                "narration": k,
                "interaction": "listen" if k in ("shells", "sound") else "confirm" if k in CHOICES else "advance",
                "quiz": k in QUIZ,
                "options": [{"id": option, "text": label} for option, label in CHOICES.get(k, {}).items()]
                if k not in ("shells", "sound")
                else [{"id": side, "text": "Ракушка"} for side in ("left", "right")],
            }
            for k, v in PROMPTS.items()
        ],
        "peopleVisible": people,
        "recordings": {key: audio_reply(key) for key in ("intro", "rahman-name", "rahman-definition")},
        "pendingRecordings": ["rain-ar", "rahman-slow", "dua-ru", "dua-ar"],
        "editorialStatus": "pilot",
    }
