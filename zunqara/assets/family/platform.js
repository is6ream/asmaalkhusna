"use strict";
const main = document.querySelector("main");
const PEOPLE = {
  alia: { name: "Алия", age: "4 года", pic: "alia" },
  yusuf: { name: "Юсуф", age: "7 лет", pic: "adam" },
};
const ITEMS = {
  names: {
    course: true,
    title: "Имена Аллаха",
    unit: RAHMAN.title,
    detail: "История, две игры и награда в саду.",
    symbol: "ر",
  },
  ...Object.fromEntries([...guidedNames].map(([id,lesson])=>[id,{
    course:true, parentCourse:"names", title:"Имена Аллаха", unit:lesson.title, detail:lesson.child.activity,
  }])),
  letters: {
    course: true,
    title: "Первые арабские буквы",
    unit: "Алиф и ба",
    detail: "Найди ба и алиф в слове باب и узнай его значение.",
    symbol: "ب",
  },
  nature: {
    course: true, title: "Мир вокруг нас", unit: "Что нужно растению?",
    detail: "Сравни два ростка и открой дневник наблюдений.", symbol: "❧",
  },
  ...Object.fromEntries(alphabetUnits.slice(1).map(u=>[u.id,{
    course:true, parentCourse:"letters", title:"Арабские буквы", unit:u.title,
  }])),
  review: {
    course: false,
    title: "Повторение",
    unit: "Различаем буквы",
    detail: "Два коротких задания на узнавание алифа и ба.",
    symbol: "↻",
  },
  audio: {
    course: false,
    title: "Аудиотека",
    unit: "Вода для котёнка",
    detail: "Короткая история о заботе. Можно слушать вместе.",
    symbol: "♫",
  },
  homePractice: { course: false, title: "Практика дома", unit: "Разговор о благодарности" },
  plantLog: { course: false, title: "Дневник ростка", unit: "Наблюдение за растением" },
};
const COURSE_KEYS = Object.keys(ITEMS).filter(k=>ITEMS[k].course && !ITEMS[k].parentCourse);
const requestedChild = new URLSearchParams(location.search).get("child");
const childEntryProfile = Object.hasOwn(PEOPLE,requestedChild) ? requestedChild : null;
document.documentElement.toggleAttribute("data-child-entry", Boolean(childEntryProfile));
const ASSIGNABLE = [...alphabetById.keys(),...nameActivities,"nature","review","audio"];
const FRIENDS = { adam: "Адам", alia: "Алия", bird: "Птичка" };
const ROOT = "zungara.platform.v1.";
const SRC = "assets/family/";
const SKY = "assets/zungara-sky/";
const LEGACY_K = "./Zungara — макет уроков.html?demo=1";
const LEGACY_A = "./Zungara — взрослый макет.html?demo=1";
let transient = new Map(),
  storageOK = true;
try {
  localStorage.setItem(ROOT + "check", "1");
  localStorage.removeItem(ROOT + "check");
} catch {
  storageOK = false;
}
function read(key, fallback = null) {
  try {
    const raw = storageOK
      ? localStorage.getItem(ROOT + key)
      : transient.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  const raw = JSON.stringify(value);
  transient.set(key, raw);
  if (storageOK) {
    try {
      localStorage.setItem(ROOT + key, raw);
    } catch {
      storageOK = false;
      notice(
        "Память браузера недоступна. Данные сохраняются до закрытия страницы.",
      );
    }
  }
}
function records(prefix) {
  const keys = storageOK
    ? Object.keys(localStorage)
        .filter((k) => k.startsWith(ROOT))
        .map((k) => k.slice(ROOT.length))
    : Array.from(transient.keys());
  return keys
    .filter((k) => k.startsWith(prefix))
    .map((k) => read(k))
    .filter(Boolean);
}
function id() {
  return (
    globalThis.crypto.randomUUID?.() ||
    Date.now().toString(36) + Math.random().toString(36).slice(2)
  );
}
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const format = (t) =>
  new Intl.DateTimeFormat("ru", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(t);
const link = (url, label, cls = "btn") =>
  `<a class="${cls}" href="${esc(url)}">${label}</a>`;
const button = (action, label, value = "", cls = "btn") =>
  `<button type="button" class="${cls}" data-do="${esc(action)}" data-value="${esc(value)}">${label}</button>`;
const pill = (text, cls = "") => `<span class="tag ${cls}">${text}</span>`;
const avatar = (p) =>
  `<span class="avatar ${p}"><img src="${SKY}characters/${PEOPLE[p].pic}.webp" alt=""></span>`;
const key = (p, t) => "draft." + p + "." + t;
const entries = (p) =>
  records("event.")
    .filter((e) => e.profile === p)
    .sort((a, b) => b.time - a.time);
function pending(p) {
  const done = new Set(
    entries(p)
      .map((e) => e.task)
      .filter(Boolean),
  );
  return records("task.")
    .filter(
      (t) => t.profile === p && !read("cancel." + t.id) && !done.has(t.id),
    )
    .sort((a, b) => a.time - b.time);
}
const done = (p, t) => entries(p).some((e) => e.type === t);
function activitySource(event) {
  if(event.source==="parent")return "Отметка родителя";
  if(event.task)return "Задание родителя выполнено";
  return event.practice?"Повторное прохождение":"Самостоятельное занятие";
}
let notifyTimer, voice, view, profile, type, part, activeAdultLesson;
function notice(text) {
  const el = document.getElementById("notice");
  el.textContent = text;
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => (el.textContent = ""), 3700);
}
function stopVoice() {
  if (voice) {
    voice.pause();
    voice = null;
  }
}
function speak(file) {
  stopVoice();
  const track=nameMedia[file];
  const playback = new Audio();
  voice = playback;
  function play(src) {
    if(voice!==playback)return;
    playback.src=src;
    return playback.play();
  }
  const request=track?.bank?window.resolveNameVoice(track).then(play):play(alphabetVoicePaths[file] || track?.demoPath || (file === "bab" ? PLACE_ART + "bab.mp3" : SRC + file + ".mp3"));
  request.catch(error => {
    if (voice===playback && error.name!=="AbortError") notice("Нажмите кнопку озвучки ещё раз.");
  });
}
function go(hash) {
  if (location.hash === "#" + hash) {
    render();
    return;
  }
  location.hash = hash;
}
function hero(kicker, title, copy) {
  return `<section class="hero"><img class="hero-illustration" data-theme-hero src="${PLACE_ART}${themeKey()}.webp" alt=""><div class="copy"><p class="kicker">${kicker}</p><h1>${title}</h1><p>${copy}</p></div></section>`;
}
function profiles(mode, p, suffix = "") {
  return `<div class="grid profiles section">${Object.entries(PEOPLE)
    .map(
      ([i, v]) =>
        `<a class="profile" href="#${mode}/${i}${suffix}" ${p === i ? 'aria-current="page"' : ""}>${avatar(i)}<span><b>${v.name}</b><small>${v.age}</small>${mode === "family" ? "<small>Уроков: " + new Set(entries(i).filter(e=>ITEMS[e.type]?.course).map(e=>e.type)).size + " · Сервисы: " + entries(i).filter((e) => !ITEMS[e.type].course).length + "</small>" : ""}</span><span class="arrow">›</span></a>`,
    )
    .join("")}</div>`;
}
function progressPanel(p, t) {
  if(t==="letters")return alphabetPanel(p);
  const item = ITEMS[t],
    es = entries(p).filter((e) => e.type === t),
    draft = read(key(p, t)),
    started = draft && !read("event." + draft.id);
  if(t==="names"){
    const units=nameActivities;
    const completed=completedNames(p), count=completed.size;
    const rows=nameGroups(l=>{
      const unit=nameActivity(l),draft=read(key(p,unit)),state=completed.has(unit)?"Пройден":draft?"Начат":"Впереди";
      return '<div class="metric"><span>'+esc(ITEMS[unit].unit)+'</span><strong>'+state+'</strong></div>';
    },Math.max(0,units.findIndex(unit=>!completed.has(unit))));
    return '<article class="panel"><h3>Имена Аллаха</h3><p>Пройдено уроков: '+count+' из '+units.length+'</p><progress max="'+units.length+'" value="'+count+'" aria-label="Прогресс по курсу"></progress>'+rows+'</article>';
  }
  const label = es.length ? "1 из 1" : started ? "Начат · 0 из 1" : "0 из 1";
  return `<article class="panel"><div class="feature"><span class="seal ${t === "letters" ? "blue" : ""}" aria-hidden="true">${item.symbol}</span><div><h3>${item.title}</h3><small>${item.unit}</small></div></div><div class="progress"><i style="width:${es.length ? 100 : 0}%"></i></div><div class="metric"><small>Пробный урок</small><strong>${label}</strong></div><p class="quiet">${esc(es[0]?.result || "После занятия здесь появится результат.")}</p></article>`;
}
function servicePanel(p, t) {
  const es = entries(p).filter((e) => e.type === t);
  return `<div class="row"><div><b>${ITEMS[t].title}</b><small>${esc(es[0]?.result || ITEMS[t].unit)}</small></div>${pill("Занятий: " + es.length)}</div>`;
}
function taskRows(p, parent, tasks = pending(p)) {
  const latest = parent && entries(p).find(e=>e.task);
  const waiting = tasks.length
    ? tasks
        .map(
          (t) =>
            `<div class="row"><div><b>${ITEMS[t.type].unit}</b><small>${ITEMS[t.type].title} · ${esc(t.due)}</small>${parent ? '<small>'+ (activityCourse(t.type)===activeCourse(p) ? 'Ждёт выполнения' : 'Появится у ребёнка после смены курса') +'</small>' : ''}</div><div class="actions">${parent ? button("cancel", "Снять", t.id, "btn soft") : button("start", ITEMS[t.type].course ? "Начать урок" : "Начать", t.type)}</div></div>`,
        )
        .join("")
    : '<p class="muted">Пока нет назначенных заданий.</p>';
  return waiting + (latest ? '<div class="journal-entry"><small>Выполнено · '+format(latest.time)+'</small><h3>'+ITEMS[latest.type].unit+'</h3><p>'+esc(latest.result)+'</p>'+reportSteps(latest)+link("#report/"+p,"Отчёт за неделю","back")+'</div>' : "");
}
function sampleReport(p) {
  const info =
    p === "alia"
      ? [
          "Имена Аллаха",
          "Завершила две игры об Ар-Рахмане. Отсроченная проверка имени впереди.",
          "Аудиотека",
          "Послушала историю о заботе вместе с родителем.",
          "Перед сном назвать одно благо за день.",
        ]
      : [
          "Арабские буквы",
          "Нашёл ба самостоятельно. Для алифа пригодилась подсказка.",
          "Повторение",
          "Вернулся к различению двух букв в отдельной игре.",
          "Предложить новый пример в другой день.",
        ];
  return `<details class="panel section"><summary>Пример недельного отчёта · ${PEOPLE[p].name}</summary><p class="quiet muted">Подготовленный пример для показа. Реальные занятия этого браузера записаны в дневнике выше.</p><div class="grid"><div><h3>${info[0]}</h3><p>${info[1]}</p></div><div><h3>${info[2]}</h3><p>${info[3]}</p></div></div><div class="note"><strong>Следующий шаг</strong><br>${info[4]}</div></details>`;
}
function family(p) {
  const person = PEOPLE[p],
    ev = entries(p);
  let legacy = null;
  try {
    legacy = JSON.parse(localStorage.getItem("zungara.child.live.v1." + p));
  } catch {}
  const oldLessons = Array.isArray(legacy?.lessons) ? legacy.lessons : [];
  const extended = oldLessons.some((lesson) => lesson.started || lesson.done)
    ? `<p class="note">Большая карта имён · завершено этапов: ${oldLessons.filter((lesson) => lesson.done).length} из ${oldLessons.length}. ${link(LEGACY_K + "&child=" + p, "Открыть маршрут", "back")}</p>`
    : "";

  return (
    hero(
      "Семейный кабинет",
      "Моя семья",
      "Курсы, задания и маленькие открытия каждого ребёнка.",
      "world",
    ) +
    profiles("family", p) +
    courseChoice(p) +
    '<div class="actions">' + link("#report/" + p, "Отчёт за неделю", "btn soft") + '<button type="button" class="btn soft" data-scroll-assign>Назначить задание ↓</button></div>' +
    `<section class="section"><div class="headrow"><h2>Занятия · ${person.name}</h2></div><div class="grid">${COURSE_KEYS.map(t=>progressPanel(p,t)).join("")}</div>${extended}</section>
 <section class="section panel" id="assignment"><h2>Назначить задание</h2><form id="assign" class="assign"><label class="field">Кому<select name="recipient">${Object.entries(
   PEOPLE,
 )
   .map(
     ([i, v]) =>
       `<option value="${i}" ${p === i ? "selected" : ""}>${v.name}</option>`,
   )
   .join(
     "",
   )}</select></label><label class="field">Занятие<select name="activity"><optgroup label="Арабские буквы">${alphabetUnits.map(u=>`<option value="${u.id}">Урок · ${esc(u.title)}</option>`).join("")}</optgroup>${nameLessons.map(lesson=>`<option value="${nameActivity(lesson)}">Урок · ${esc(lesson.title)}</option>`).join("")}<option value="nature">Урок · Что нужно растению?</option><option value="review">Повторение · Различаем буквы</option><option value="audio">Аудиотека · Вода для котёнка</option></select></label><label class="field">Когда<select name="due"><option>Сегодня</option><option>Завтра</option><option>Когда удобно</option></select></label><button class="btn">Назначить</button></form></section>
 <div class="grid section"><section class="panel"><h2>Задания · ${person.name}</h2>${taskRows(p, true)}</section><section class="panel"><h2>Сервисы</h2>${servicePanel(p, "review")}${servicePanel(p, "audio")}${servicePanel(p, "homePractice")}${done(p,"nature")?servicePanel(p,"plantLog")+link("#plantlog/"+p,"Дневник ростка →","back"):""}${link("#practice/"+p,"Открыть практику дома →","back")}</section></div>
 <section class="panel section"><h2>Дневник занятий</h2>${ev.length ? ev.map((e) => `<div class="row"><div><b>${ITEMS[e.type].unit}</b><small>${esc(e.result)}</small><small>${format(e.time)} · ${activitySource(e)}</small></div>${pill(ITEMS[e.type].course ? "Курс" : "Сервис")}</div>`).join("") : '<p class="muted">У этого ребёнка пока нет завершённых занятий.</p>'}
 ${ev.length ? `<div class="note"><b>Что сделать дальше</b><br>${["nature","plantLog"].includes(ev[0].type) ? "Понаблюдайте за тем же растением в другой день и сравните число листьев." : guidedNames.has(ev[0].type) ? esc(guidedNames.get(ev[0].type).home.prompt) : ev[0].type === "names" ? "Перед сном предложите назвать одно благо за сегодня." : ev[0].type === "audio" ? "Вместе обсудите, как девочка помогла котёнку." : "В другой день предложите узнать букву в коротком повторении."}</div>` : ""}</section>` +
    sampleReport(p)
  );
}
function activeCourse(p) {
  const saved = read("active-course."+p);
  return COURSE_KEYS.includes(saved) ? saved : "names";
}
function childRouteAllowed(view, activity, course) {
  if(view==="learn"||view==="result")return ASSIGNABLE.includes(activity)&&activityCourse(activity)===course;
  if(["namecard","namecollection","friend"].includes(view))return course==="names";
  if(["collection","place","discovery"].includes(view))return course==="letters";
  if(view==="plantlog")return course==="nature";
  return view==="child";
}
function activityCourse(activity) {
  if(activity==="review")return "letters";
  if(activity==="audio")return "names";
  return ITEMS[activity]?.parentCourse || activity;
}
function childEntryUrl(p) {
  const query=new URLSearchParams(location.search);
  query.set("child",p);
  return "?"+query+"#child/"+p;
}
function courseChoice(p) {
  const current=activeCourse(p);
  return `<section class="panel section course-choice"><div class="headrow"><div><p class="kicker">Детский вход</p><h2>Курс для ребёнка</h2></div>${pill("Сейчас · "+COURSES[current].title)}</div>
    <p>При входе под профилем «${PEOPLE[p].name}» откроется выбранный курс. Если поменять курс, прогресс и задания сохранятся.</p>
    <form id="course-choice" class="assign"><label class="field">Какой курс открыть<select name="course">${COURSE_KEYS.map(course=>`<option value="${course}" ${course===current?"selected":""}>${COURSES[course].title}</option>`).join("")}</select></label><button class="btn">Сохранить курс</button>${link(childEntryUrl(p),"Открыть как ребёнок →","btn soft")}</form></section>`;
}
function child(p) {
  const course=activeCourse(p);
  const units=course==="names"?nameActivities:course==="letters"?alphabetUnits.map(u=>u.id):["nature"];
  const completed=new Set(entries(p).map(e=>e.type));
  const tasks=pending(p).filter(task=>activityCourse(task.type)===course);
  const inProgress=[...new Set([...units,...tasks.map(t=>t.type)])].map(activity=>({activity,draft:read(key(p,activity))}))
    .filter(({draft})=>draft&&!read("event."+draft.id)).sort((a,b)=>(b.draft.updatedAt||0)-(a.draft.updatedAt||0))[0]?.activity;
  const next=inProgress || tasks[0]?.type || units.find(unit=>!completed.has(unit));
  const task=tasks.find(t=>t.type===next);
  const heading=next ? (inProgress?"Продолжи с того же места":task?"Задание от родителя":"Следующий урок") : "Курс пройден";
  const action=next?button("start",inProgress?"Продолжить урок":task?"Начать урок":"Начать",next):button("start","Повторить первый урок",units[0],"btn soft");
  const count=units.filter(unit=>completed.has(unit)).length;
  const library=themeKey()==="library";
  const remaining=tasks.filter(t=>t!==task);
  const collection=course==="names"?link(nameCollectionUrl(p),library?"Моя книга имён":"Моя тропа имён","btn soft"):
    course==="letters"&&wordCompleted(p)?prizeLink(p):
    course==="nature"&&completed.has("nature")?link("#plantlog/"+p,"Дневник ростка","btn soft"):"";
  const repeat=course==="letters"&&completed.has("letters")?button("start","Повторить алиф и ба","review","btn soft"):"";
  const visual=catalogImage((library?"spines-":"")+course);
  return `<article class="catalog-detail focus-course"><div class="detail-cover">${visual}</div><div class="detail-body">
    <p class="kicker">Мой курс · ${PEOPLE[p].name}</p><h1>${COURSES[course].title}</h1><p>Пройдено ${count} из ${units.length}</p>
    <progress max="${units.length}" value="${count}" aria-label="Прогресс курса"></progress></div></article>
    <section class="panel section focus-next"><p class="kicker">${heading}</p>${next?`<h2>${esc(ITEMS[next].unit)}</h2>`:"<h2>Ты прошёл все уроки!</h2>"}${task?`<p class="muted">${esc(task.due)}</p>`:""}<div class="actions">${action}</div></section>
    ${remaining.length?`<section class="panel section"><h2>Другие задания курса</h2>${taskRows(p,false,remaining)}</section>`:""}
    ${collection||repeat?`<section class="panel section"><h2>Повторение и коллекция</h2><div class="actions">${collection}${repeat}</div></section>`:""}`;
}
function start(t) {
  if (!ASSIGNABLE.includes(t) || (childEntryProfile && activityCourse(t)!==activeCourse(profile))) return;
  let d = read(key(profile, t));
  const task = pending(profile).find((x) => x.type === t);
  if (!d || read("event." + d.id)) {
    d = { id: id(), step: 0, picks: [], miss: 0, task: task?.id || null };
  } else if (task) d.task = task.id;
  if(t==="letters" && d.lessonVersion!==WORD_LESSON) d={id:d.id,task:d.task,step:0,lessonVersion:WORD_LESSON,answers:[]};
  if(t==="names")Object.assign(d,nameMetadata);
  if(guidedNames.has(t))Object.assign(d,lessonMeta(guidedNames.get(t)));
  d.updatedAt=Date.now();
  save(key(profile, t), d);
  go("learn/" + profile + "/" + t);
}
function changeDraft(changes) {
  const d = read(key(profile, type));
  Object.assign(d, changes, {updatedAt:Date.now()});
  save(key(profile, type), d);
  render();
}
function finish(result, details = {}) {
  const d = read(key(profile, type));
  if (!d) return;
  if (!read("event." + d.id)) {
    const assigned = pending(profile).find((t) => t.id === d.task && t.type === type);
    save("event." + d.id, {
      id: d.id,
      profile,
      type,
      time: Date.now(),
      task: assigned?.id || null,
      practice: ITEMS[type].course && done(profile,type),
      ...details,
      result,
    });
  }
  go("result/" + profile + "/" + type);
}
function shell(p, title, stage, body) {
  return `<article class="lesson"><div class="rail">${link("#child/" + p, "← " + PEOPLE[p].name, "back")}<span class="step">${stage}</span></div><h1>${title}</h1>${body}</article>`;
}
function playBtn(file, label = "Прослушать") {
  return button("speak", "▷ " + label, file, "btn soft");
}
function friends(p, only = false) {
  return shell(
    p,
    esc(nameSteps.companion.voice),
    "Мой спутник",
    playBtn("friend", "Послушать вопрос") +
      `<div class="choices friends">${Object.entries(FRIENDS)
        .map(([i, v]) =>
          button(
            only ? "swap" : "friend",
            `<img src="${SKY}characters/${i}.webp" alt=""><b>${v}</b>`,
            i,
            "choice",
          ),
        )
        .join("")}</div>`,
  );
}
const LETTERS = {
  alif: ["ا", "Алиф", "Одна прямая черта."],
  ba: ["ب", "Ба", "Чашечка и одна точка снизу."],
};
function letterReview(p, d) {
  const no = d.step;
  const target = ["alif", "ba"][no];
  const order = no === 0 ? ["ba", "alif"] : ["alif", "ba"];
  const [, name, tip] = LETTERS[target];
  return shell(
    p,
    "Найди букву «" + name + "»",
    "Повторение · " + (no + 1) + " из 2",
    `<p>Коснись нужной буквы.</p>${button("help", "Подсказка со звуком", "", "btn soft")}<div class="letters">${order.map((i) => `<button aria-label="Буква ${LETTERS[i][1]}" class="choice ar big" data-do="answer" data-value="${i}"><span lang="ar" dir="rtl">${LETTERS[i][0]}</span></button>`).join("")}</div>${d.hint ? `<p class="note" role="status">Попробуй ещё раз. ${tip}</p>` : ""}`,
  );
}
function audioPage(p) {
  return shell(
    p,
    "Вода для котёнка",
    "Аудиотека",
    `<img class="art" src="${SKY}route/kitten.webp" alt="Алия заботится о котёнке"><p>Короткая история о заботе. После прослушивания результат появится в семейном дневнике.</p><audio controls preload="auto" data-track="garden" src="${SRC}garden.mp3"></audio><details><summary>Прочитать историю</summary><p>Утром Алия вышла в сад. Под деревом сидел маленький котёнок. Рядом стояла пустая миска. Алия принесла чистую воду и поставила миску в тени. Котёнок напился и устроился рядом. Кому сегодня можешь помочь ты?</p></details><p id="audio-status" role="status"></p>`,
  );
}
function reward(p, t) {
  const event = entries(p).find((e) => e.type === t);
  if (!event) return child(p);
  if(t==="nature")return plantReward(p);
  if(t==="names")return nameReward(p,event);
  if(guidedNames.has(t))return guidedReward(p,guidedNames.get(t));
  if (t==="letters" && event.lessonVersion===WORD_LESSON) return wordReward(p,event);
  if (alphabetById.has(t) && t!=="letters") return alphabetReward(p,alphabetById.get(t),event);
  return shell(
    p,
    "Занятие завершено",
    ITEMS[t].title,
    `<p class="callout">${esc(event.result)}</p><div class="actions">${t==="letters"?alphabetNext(p,alphabetUnits[0]):""}${link("#child/" + p, "В мой кабинет")}${reportLink(p)}</div>`,
  );
}
function bindAudio() {
  const player = main.querySelector("audio[data-track]");
  if (!player) return;
  const isAdult = player.dataset.track === "adult",
    learner = profile,
    activity = type;
  const lesson=activeAdultLesson;
  if(player.dataset.voice){
    const track=nameMedia[player.dataset.voice];
    window.resolveNameVoice(track).then(src=>{if(player.isConnected)player.src=src;}).catch(()=>{
      if(player.isConnected)document.getElementById("audio-status").textContent="Не удалось открыть запись. Откройте вкладку «Аудио» ещё раз.";
    });
  }
  const run = isAdult ? adultKey(lesson) : read(key(learner, activity)).id;
  const k = "listen." + run,
    old = read(k, (isAdult && originalNameEdition(lesson) && read("listen.adult")) || { at: 0, ranges: [] });
  let stamp = -1;
  function snapshot() {
    const ranges = read(k, old).ranges.slice();
    for (let i = 0; i < player.played.length; i++)
      ranges.push([player.played.start(i), player.played.end(i)]);
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const pair of ranges) {
      const last = merged[merged.length - 1];
      if (last && pair[0] <= last[1] + 0.12)
        last[1] = Math.max(pair[1], last[1]);
      else merged.push([...pair]);
    }
    save(k, { at: player.currentTime, ranges: merged });
    return merged;
  }
  player.addEventListener("loadedmetadata", () => {
    if (old.at > 0 && old.at < player.duration - 0.6)
      player.currentTime = old.at;
  });
  player.addEventListener("timeupdate", () => {
    const sec = Math.floor(player.currentTime);
    if (sec !== stamp) {
      stamp = sec;
      snapshot();
    }
  });
  player.addEventListener("pause", snapshot);
  player.addEventListener("ended", () => {
    if (!player.isConnected) return;
    const ranges = snapshot();
    const amount = ranges.reduce((total, [s, e]) => total + e - s, 0);
    if (amount < player.duration - 0.6) {
      document.getElementById("audio-status").textContent =
        "Часть записи пропущена. Дослушайте её, чтобы завершить занятие.";
      return;
    }
    if (isAdult) {
      const a = adultProgress(lesson);
      a.audio = true;
      save(adultKey(lesson)+".progress", a);
      render();
      notice("Аудиоурок прослушан полностью.");
    } else finish("История прослушана полностью. Это запись о слушании.");
  });
}
function render() {
  stopVoice();
  drawTheme();
  const path = location.hash.slice(1).split("/");
  view = path[0] || (childEntryProfile ? "child" : "home");
  const lastProfile = read("active-profile");
  profile = childEntryProfile || (Object.hasOwn(PEOPLE, path[1]) ? path[1] : Object.hasOwn(PEOPLE,lastProfile) ? lastProfile : "alia");
  type = Object.hasOwn(ITEMS, path[2]) ? path[2] : "names";
  if(childEntryProfile && ((path[1] && path[1]!==profile) || !childRouteAllowed(view,path[2],activeCourse(profile)))) {
    history.replaceState(null,"","#child/"+profile);
    path.splice(0,path.length,"child",profile);
    view="child";
  }
  if(view==="child"&&!childEntryProfile){location.replace(childEntryUrl(profile));return;}
  if(!childEntryProfile && Object.hasOwn(PEOPLE,path[1]) && profile!==lastProfile) save("active-profile",profile);
  activeAdultLesson=(view==="adult" && guidedNames.get(path[1])) || RAHMAN;
  part = activeAdultLesson===RAHMAN?path[1]:path[2];
  let body,
    mode = "child";
  if (view === "home") {
    mode="home";body=platformHome(profile);
  } else if (view==="catalog") {
    mode="catalog";body=catalog(profile,path[2]);
  } else if (view==="course" || view==="service") {
    const isCourse=view==="course", slug=path[2];
    if(isCourse?!Object.hasOwn(COURSES,slug):!["audio","review"].includes(slug)){go("catalog/"+profile);return;}
    mode="catalog";body=entryDetail(profile,slug,isCourse,path[3]);
  } else if(view==="practice") {
    mode="family";body=homePractice(profile);
  } else if(view==="plantlog") {
    mode="family";body=plantLog(profile);
  } else if(view==="namecollection") {
    body=nameShelf(profile,path[2]);
  } else if(view==="namecard") {
    const lesson=guidedNames.get(path[2]);
    if((path[2]&&!lesson)||!done(profile,lesson?lesson.lessonId:"names")){go("child/"+profile);return;}
    body=lesson?guidedReward(profile,lesson,true):nameCollection(profile);
  } else if (view === "report") {
    mode="family";
    body=weekReport(profile);
  } else if (["collection","place","discovery"].includes(view)) {
    if (!wordCompleted(profile)) { go("child/"+profile); return; }
    body=view==="collection"?collection(profile):place(profile,view==="discovery");
  } else if (view === "adult") {
    mode = "adult";
    body = adult(activeAdultLesson,part);
  } else if (view === "child") {
    body = child(profile);
  } else if (view === "friend") {
    body = friends(profile, true);
  } else if (view === "result") {
    body = reward(profile, type);
  } else if (view === "learn") {
    const d = read(key(profile, type));
    if (!d) {
      go("child/" + profile);
      return;
    }
    if (read("event." + d.id)) {
      body = reward(profile, type);
    } else if (alphabetById.has(type)) {
      if(type==="letters" && d.lessonVersion!==WORD_LESSON){start("letters");return;}
      body=wordLesson(profile,d,alphabetById.get(type));
    } else if (type === "names") {
      body = nameLesson(profile, d);
    } else if(guidedNames.has(type)){
      body=guidedLesson(profile,d,guidedNames.get(type));
    } else if (type === "nature") {
      body = plantLesson(profile, d);
    } else if (type === "audio") {
      body = audioPage(profile);
    } else {
      body = letterReview(profile, d);
    }
  } else {
    mode = "family";
    view = "family";
    body = family(profile);
  }
  main.innerHTML =
    (!storageOK
      ? '<p class="note">Сохранение в браузере отключено. Результаты доступны до закрытия страницы.</p>'
      : "") + body;
  const assignForm=main.querySelector("#assign");
  if(view==="family" && assignForm && ASSIGNABLE.includes(path[2])){
    assignForm.elements.activity.value=path[2];
    assignForm.elements.recipient.focus({preventScroll:true});
    assignForm.scrollIntoView({block:"center",behavior:"instant"});
  }
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const m = a.dataset.nav;
    a.href = childEntryProfile ? "#child/"+profile : m === "adult" ? "#adult" : m==="child" ? childEntryUrl(profile) : "#" + m + "/" + profile;
    if (m === mode) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.title =
    (main.querySelector("h1")?.textContent || "Семья") + " · Zungara";
  const renderedDraft = view === "learn" ? read(key(profile,type)) : null;
  main.dataset.run = renderedDraft?.id || "";
  main.dataset.step = String(renderedDraft?.step ?? "");
  bindAudio();
  const quoteId=path[activeAdultLesson===RAHMAN?2:3];
  if(view==="adult" && quoteId) {
    const excerpt=document.getElementById("excerpt-"+quoteId);
    if(excerpt){excerpt.focus({preventScroll:true});excerpt.scrollIntoView({block:"center"});return true;}
  }
}
main.addEventListener("input", e=>{
  if(!e.target.matches("[data-name-search]"))return;
  const picker=e.target.closest(".unit-picker");
  const normalize=value=>value.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/[\s’'\-ـ]/g,"");
  const raw=e.target.value.trim(), query=normalize(raw);
  let matches=0;
  for(const group of picker.querySelectorAll(".names-group")){
    let visible=0;
    for(const a of group.querySelectorAll("[data-name-option]")){
      const match=/^\d+$/.test(raw)?a.dataset.nameOption.split(" ")[0]===raw:normalize(a.dataset.nameOption).includes(query);
      a.hidden=!match; if(match)visible++;
    }
    matches+=visible;group.hidden=!visible;
    group.open=query?visible>0:!!group.querySelector('[aria-current="page"]');
  }
  picker.querySelector("[data-search-status]").textContent=query?(matches?"Найдено: "+matches:"Совпадений нет. Попробуйте номер урока или часть имени."):"";
});
main.addEventListener("submit", (e) => {
  if(e.target.id==="course-choice" && view==="family") {
    e.preventDefault();
    const course=new FormData(e.target).get("course");
    if(COURSE_KEYS.includes(course)) {
      save("active-course."+profile,course);
      render();
      main.querySelector("#course-choice select").focus();
      notice("Выбран курс «"+COURSES[course].title+"» для профиля «"+PEOPLE[profile].name+"».");
    }
    return;
  }
  if (e.target.id==="plant-log" && view==="plantlog") {
    e.preventDefault();
    if(!childEntryProfile)savePlantLog(profile,e.target.elements.leaves);
    return;
  }
  if (e.target.id !== "assign") return;
  e.preventDefault();
  const data = new FormData(e.target);
  const p = data.get("recipient"),
    t = data.get("activity"),
    due = data.get("due");
  if (!Object.hasOwn(PEOPLE, p) || !ASSIGNABLE.includes(t)) return;
  if (pending(p).some((task) => task.type === t)) {
    notice("Это задание уже есть у ребёнка.");
    return;
  }
  const when = new Date();
  if (due === "Завтра") when.setDate(when.getDate() + 1);
  const dueLabel =
    due === "Когда удобно"
      ? due
      : new Intl.DateTimeFormat("ru", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(when);
  const task = {
    id: id(),
    profile: p,
    type: t,
    ...(t==="names"?nameMetadata:guidedNames.has(t)?lessonMeta(guidedNames.get(t)):{}),
    time: Date.now(),
    due: dueLabel,
  };
  save("task." + task.id, task);
  if (profile === p && !location.hash.split("/")[2]) {
    render();
  } else {
    go("family/" + p);
  }
  notice("Задание назначено · " + PEOPLE[p].name);
});
main.addEventListener("click", (e) => {
  if(e.target.closest("[data-scroll-assign]")){
    e.preventDefault();document.querySelector("#assign select").focus();return;
  }
  const el = e.target.closest("button[data-do]");
  if (!el || el.disabled) return;
  const action = el.dataset.do,
    v = el.dataset.value;
  if(action==="confirmPractice" && view==="practice"){confirmPractice(profile);return;}
  if(action==="gardenSpot"&&view==="place"&&themeKey()==="campus"){
    if(v==="door"){go("discovery/"+profile+"/letters");}
    else document.getElementById("garden-hint").textContent=v==="tree"?"Это дерево. Поищи дверь справа, у теплицы.":"Это фонтан. У двери есть ручка — найди её у теплицы.";
    return;
  }
  if (action === "start") {
    start(v);
    return;
  }
  if (action === "speak") {
    speak(v);
    return;
  }
  if (action === "cancel") {
    const t = read("task." + v);
    if (t && t.profile === profile) {
      save("cancel." + v, true);
      render();
      notice("Задание снято.");
    }
    return;
  }
  if (action === "changeFriend") {
    go("friend/" + profile);
    return;
  }
  if (action === "swap" || action === "friend") {
    if (!Object.hasOwn(FRIENDS, v)) return;
    save("friend." + profile, v);
    if (action === "swap") go("child/" + profile);
    else changeDraft({ step: 2 });
    notice(FRIENDS[v] + " теперь с тобой!");
    return;
  }
  if (view === "adult") { handleAdult(activeAdultLesson,action,v); return; }
  if (view !== "learn") return;
  const d = read(key(profile, type));
  if (!d || read("event." + d.id) || d.id!==main.dataset.run || String(d.step)!==main.dataset.step) { render();return; }
  if(alphabetById.has(type)){handleWord(action,v,d,alphabetById.get(type));return;}
  if(type==="nature"){handlePlant(action,v,d);return;}
  if(guidedNames.has(type)){handleGuidedName(action,v,d,guidedNames.get(type));return;}
  if(type==="names"){handleName(action,v,d);return;}
  if (action === "help" || action === "answer") {
    const no = d.step;
    const target = ["alif", "ba"][no];
    if (!target) return;
    if (action === "help") {
      changeDraft({ hint: true });
      speak(target);
      return;
    }
    if (v !== target) {
      changeDraft({ hint: true, miss: d.miss + 1 });
      return;
    }
    const proof = [
      ...(d.proof || []),
      LETTERS[target][1] + " — " + (d.hint ? "с подсказкой" : "самостоятельно"),
    ];
    if (no === 1) {
      finish(proof.join(". ") + ".");
      return;
    }
    changeDraft({ step: d.step + 1, proof, hint: false });
    notice("Верно! Теперь другая буква.");
  }
});
window.addEventListener("hashchange", () => {
  if(render())return;
  if(view==="family" && location.hash.split("/")[2] && main.querySelector("#assign"))return;
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});
window.addEventListener("storage", (e) => {
  if (!e.key?.startsWith(ROOT)) return;
  if(childEntryProfile && e.key===ROOT+"active-course."+childEntryProfile){render();return;}
  if(e.key===ROOT+"theme"){refreshTheme();return;}
  if(e.key===ROOT+"active-profile")return;
  if(view==="adult" && e.key.startsWith(ROOT+"adult.") && (part!=="sound"||!main.querySelector("audio")||main.querySelector("audio").paused)){render();return;}
  if(view==="plantlog" && e.key.startsWith(ROOT+"event.plant-log-"+profile+"-")){render();return;}
  if(["home","course","service","practice","namecard"].includes(view) && (e.key.startsWith(ROOT+"event.")||e.key.startsWith(ROOT+"draft."))){render();return;}
  if (["family", "child", "report"].includes(view) || (view==="learn" && (e.key===ROOT+key(profile,type)||e.key===ROOT+"event."+main.dataset.run))) render();
});
document.querySelectorAll("[data-theme-choice]").forEach(b=>b.addEventListener("click",()=>setTheme(b.dataset.themeChoice)));
window.addEventListener("pageshow", (e) => {
  if (e.persisted) render();
});
render();
