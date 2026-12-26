"""Проверка пакета первого урока. Запуск из любой папки: python путь/validate.py."""
import csv
import hashlib
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs, self.ids = [], set()

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if "id" in data:
            self.ids.add(data["id"])
        if tag == "a" and "href" in data:
            self.hrefs.append(data["href"])

def verify(directory):
    def require(condition, message):
        if not condition:
            raise ValueError(message)

    def load(name):
        return json.loads((directory/name).read_text("utf-8-sig"))

    def unique(items, label):
        values = [item["id"] for item in items]
        require(all(values) and len(set(values))==len(values), "Пустой или повторный ID в "+label)
        return set(values)

    def rows(name):
        with (directory/name).open(encoding="utf-8-sig", newline="") as file:
            return list(csv.reader(file, delimiter=";"))[1:]

    course, lesson = load("course.json"), load("ar-rahman.json")
    sources = unique(course["sources"],"источниках")
    units = unique(course["units"],"программе")
    require(lesson["courseId"]==course["courseId"] and lesson["lessonId"] in units, "Карточка не связана с программой")
    require(sorted(u["order"] for u in course["units"])==list(range(1,len(units)+1)), "Нарушена нумерация программы")
    require(all(u["source"] in sources for u in course["units"]), "Не найден источник имени")
    require(set(lesson["sources"]) <= sources, "Не найден источник карточки")
    editions = {s["id"]:s for s in course["editions"]}
    edition = editions[lesson["sourceEdition"]]
    require(hashlib.sha256((directory/edition["file"]).read_bytes()).hexdigest()==edition["sha256"],"Изменился исходный DOCX")
    require(lesson["arabic"]=="الرَّحْمَٰنُ","Проверьте арабскую строку авторской карточки")
    require(unique(lesson["child"]["steps"],"сценах")=={"map","companion","card","story","gifts","thanks","award","practice"}, "Не хватает сцен первого урока")
    child = lesson["child"]
    gifts = unique(child["gifts"],"картинках")
    require(len(gifts)==child["completion"]["uniqueGifts"]==5 and len(unique(child["thanks"],"вариантах благодарности"))==4, "Нарушено условие двух игр")
    media = unique(lesson["media"],"аудио")
    require(all(g["audio"] in media for g in child["gifts"]) and lesson["adult"]["audio"] in media,"Потеряна связь с аудио")
    require(all(a["text"].strip() for a in lesson["media"]), "Пустая реплика")
    sections = {s["id"]:s["sourceText"] for s in lesson["adult"]["sections"]}
    require(set(lesson["adult"]["completion"]["allRead"])==set(sections)=={"lesson","root","practice"}, "Нарушено взрослое чтение")
    reviews = unique(lesson["review"],"редакторских вопросах")
    for issue in lesson["review"]:
        require(set(issue["sources"]) <= sources, "Неизвестный источник вопроса "+issue["id"])
    unique(lesson["adult"]["quotes"],"цитатнике")
    for item in lesson["adult"]["quotes"]:
        require(item["source"] in sources and item["review"] in reviews and item["sourceEdition"] in editions,"У цитаты потерян источник")
        require(bool(item["text"].strip()) and sections[item["sectionId"]].count(item["text"])==1, "Цитата не найдена отдельным фрагментом")
    audio = rows("Лист озвучки.csv")
    require(len(audio)==len(media) and {r[0]:r[2] for r in audio}=={a["id"]:a["text"] for a in lesson["media"]},"Дикторский лист разошёлся с уроком")
    decisions = rows("Сверка источников.csv")
    require(len(decisions)==len(reviews) and {r[0] for r in decisions}==reviews,"Вопросы сверки расходятся")
    tests=rows("Приёмка.csv")
    require(len(tests)==len({r[0] for r in tests}) and all(all(row[:4]) for row in tests) and len(tests)>=16,"Неполная ведомость приёмки")
    doc = Links()
    doc.feed((directory/"Начать здесь.html").read_text("utf-8"))
    for href in doc.hrefs:
        url = urlsplit(href)
        if url.scheme or url.netloc:
            continue
        if url.path:
            require((directory/unquote(url.path)).is_file(),"Недоступен файл "+url.path)
        elif url.fragment:
            require(url.fragment in doc.ids,"Недоступен раздел "+url.fragment)
    print(f"OK · {len(units)} имён в плане, {len(lesson['child']['steps'])} шагов, {len(media)} позиций озвучки, {len(tests)} проверок.")
    print(f"Редакция {lesson['revision']}. Решения по содержанию — в ведомости «Сверка источников.csv».")

if __name__=="__main__":
    try:
        verify(Path(__file__).resolve().parent)
    except (ValueError, KeyError, IndexError, OSError) as exc:
        print("Ошибка проверки:", exc, file=sys.stderr)
        sys.exit(1)
