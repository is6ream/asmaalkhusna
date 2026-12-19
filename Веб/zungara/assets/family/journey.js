"use strict";

const WORD_LESSON = "bab-1";
const WORD = '<bdi lang="ar" dir="rtl">باب</bdi>';
const PLACE_ART = "assets/family/journey/";
const THEMES = {
  campus: {name:"Кампус знаний", award:"Ключ от сада", place:"Двор букв", open:"Посмотреть сад на карте", enter:"Войти в сад", prize:"key", scene:"map"},
  library: {name:"Библиотека", award:"Закладка «Алиф и ба»", place:"Моя книжная полка", open:"Посмотреть на полке", enter:"Открыть на закладке", prize:"bookmark", scene:"shelf"},
};
const WORD_STEPS = [
  {question:"С какой буквы начинается слово?", instruction:"Читай справа налево.", choices:[["alif","ا","Алиф"],["ba","ب","Ба"]], answer:"ba", hint:"Посмотри на первую букву справа. У ба одна точка снизу.", proof:"Первая буква — ба"},
  {question:"Где в этом слове алиф?", instruction:"Найди длинную вертикальную черту.", choices:[["right","","Справа"],["middle","","В середине"],["left","","Слева"]], answer:"middle", hint:"Алиф стоит между двумя буквами ба.", proof:"Алиф в середине слова"},
  {question:"Что означает это слово?", instruction:"Вспомни картинку с первого шага.", choices:[["house","","Дом"],["door","","Дверь"]], answer:"door", hint:"За неё берутся, чтобы войти в дом.", proof:"Перевод слова — дверь"},
];
function themeKey() {return read("theme") === "library" ? "library" : "campus";}
function currentTheme() {return THEMES[themeKey()];}
function drawTheme() {
  const active=themeKey();
  document.documentElement.dataset.theme=active;
  document.querySelector('meta[name="theme-color"]').content=active==="library"?"#201e26":"#f7f8f0";
  for(const b of document.querySelectorAll("[data-theme-choice]")) b.setAttribute("aria-pressed",String(b.dataset.themeChoice===active));
}
function setTheme(value) {
  if(!Object.hasOwn(THEMES,value)||value===themeKey())return;
  save("theme",value);
  refreshTheme();
}
function refreshTheme() {
  drawTheme();
  // Keep the assignment form, focus and audio playback intact when only the palette changes.
  if (["home","catalog","course","service","practice","collection","place","discovery","namecard","namecollection","result","child","report"].includes(view)||(view==="learn"&&[...nameActivities,...alphabetById.keys(),"nature"].includes(type))) render();
  else {
    const art=main.querySelector("[data-theme-hero]");
    if(art) art.src=PLACE_ART+themeKey()+".webp";
    main.querySelectorAll("[data-prize-name]").forEach(el=>{el.textContent=currentTheme().award;});
  }
}
function art(name,alt,cls="") {
  return '<img class="'+cls+'" src="'+PLACE_ART+name+'.webp" alt="'+esc(alt)+'">';
}
function wordCompleted(p) {return entries(p).some(e=>e.type==="letters"&&e.lessonVersion===WORD_LESSON);}
function prizeLink(p) {return link("#collection/"+p+"/letters",currentTheme().open);}
function reportLink(p) {return childEntryProfile?"":link("#report/"+p,"Посмотреть отчёт родителя","btn soft");}
function playWord() {return button("speak","▷ Послушать слово","bab","btn soft");}
function wordLesson(p,d,unit) {
  const first=unit.id==="letters",count=unit.steps.length;
  if(!first && !d.introduced)return shell(p,unit.title,"Арабские буквы · Урок "+unit.number+" из 14",
    '<h2>Познакомься с буквами</h2>'+letterCards(unit)+'<div class="actions">'+button("wordBegin","К упражнениям →")+'</div>');
  const q=unit.steps[d.step];
  const hasChoice=q.choices.some(([value])=>value===d.selected);
  const controls=q.choices.map(([value,letter,label])=>'<button type="button" class="word-choice" data-do="wordPick" data-value="'+value+'" aria-pressed="'+(d.selected===value)+'"'+(d.correct?' disabled':'')+'>'+(letter?'<span lang="ar" dir="rtl">'+letter+'</span>':'')+label+'</button>').join("");
  const feedback=d.correct?'<p class="word-feedback positive" role="status">Верно! '+q.proof+'.</p>':d.hint?'<p class="word-feedback" role="status">'+(d.mistake?'Попробуй ещё раз. ':'')+q.hint+'</p>':'';
  const primary=d.correct?button("wordNext",d.step===count-1?"Получить награду":"Следующий шаг →"):'<button class="btn" data-do="wordCheck" '+(hasChoice?'':'disabled')+'>Проверить</button>';
  return shell(p,unit.title,"Арабские буквы · Шаг "+(d.step+1)+" из "+count,
    '<div class="lesson-track" aria-hidden="true">'+unit.steps.map((_,i)=>'<i class="'+(i<=d.step?'filled':'')+'"></i>').join('')+'</div>'+
    (first?'<div class="word-scene '+(d.step===2?'recall':'')+'"><div class="word-ink">'+WORD+(d.step===0?'<small>дверь</small>':'')+'</div>'+(d.step===2?'':art("door","Деревянная дверь с медной ручкой"))+'</div>'+
    '<div class="sound-row">'+playWord()+'</div>'+(d.step===0?'<details><summary>Послушать названия букв</summary>'+letterCards(unit)+'</details>':''):'<div class="sound-row">'+button('speak','▷ Послушать название',q.track,'btn soft')+'</div>')+'<h2>'+q.question+'</h2><p class="muted">'+q.instruction+'</p><div class="word-options" role="group" aria-label="Варианты ответа">'+controls+'</div>'+
    feedback+'<div class="actions">'+primary+(d.correct?'':button("wordHelp","Подсказка","","btn soft"))+'</div>');
}
function handleWord(action,value,d,unit) {
  if(unit.id!=="letters"&&!d.introduced){
    if(action==="wordBegin")changeDraft({introduced:true});
    return;
  }
  const q=unit.steps[d.step];
  if(action==="wordPick"&&!d.correct&&q.choices.some(([v])=>v===value)) changeDraft({selected:value,mistake:false});
  if(action==="wordHelp"&&!d.correct) changeDraft({hint:true});
  if(action==="wordCheck"&&!d.correct&&d.selected) {
    const correct=d.selected===q.answer;
    changeDraft(correct?{correct:true,mistake:false}:{selected:null,hint:true,mistake:true});
  }
  if(action==="wordNext"&&d.correct){
    const steps=[...(d.answers||[]),{id:q.answer,assisted:!!d.hint}];
    if(d.step<unit.steps.length-1)changeDraft({step:d.step+1,answers:steps,selected:null,hint:false,correct:false,mistake:false});
    else finish("Пройдены все "+unit.steps.length+" шага в уроке «"+unit.title+"».",{
      lessonVersion:unit.id==="letters"?WORD_LESSON:"alphabet-1", answers:steps
    });
  }
}
function wordReward(p,event) {
  const theme=currentTheme();
  return shell(p,"Получилось, "+PEOPLE[p].name+"!",event.task?"Задание от мамы выполнено":"Арабские буквы · Урок завершён",
    '<div class="prize-card">'+art(theme.prize,theme.award)+'<div><p class="kicker">Твоя награда</p><h2>'+theme.award+'</h2><p>'+(themeKey()==="campus"?"Ключ открывает калитку в сад Двора букв.":"Закладка лежит в книге «Арабские буквы» на твоей полке.")+'</p></div></div>'+
    '<div class="word-feedback positive">3 шага из 3 · '+WORD+' означает «дверь».</div><div class="actions">'+prizeLink(p)+alphabetNext(p,alphabetUnits[0])+reportLink(p)+'</div>');
}
function collection(p) {
  const th=currentTheme(), library=themeKey()==="library";
  return shell(p,th.place,library?"Коллекция · Арабские буквы":"Карта кампуса · Арабские буквы",
    '<div class="place-picture">'+art(th.scene,library?"Закладка с кисточкой в центральной книге на полке":"Карта Двора букв с открытой калиткой в сад")+
    (library?'':'<span class="map-pin">✓ Сад открыт</span>')+'</div>'+
    (library?'<div class="book-index"><span>Имена Аллаха</span><b>Арабские буквы</b><span>Истории и поступки</span></div>':'')+
    '<section class="place-caption"><p class="kicker">'+(library?'Моя закладка':'Открыто на карте')+'</p><h2>'+(library?'Алиф и ба':'Сад Двора букв')+'</h2><p>'+(library?'Открой книгу на странице со словом «дверь».':'Войди через калитку и найди дверь теплицы.')+'</p></section><div class="actions">'+link("#place/"+p+"/letters",th.enter)+reportLink(p)+'</div>');
}
function place(p,discovered=false) {
  const library=themeKey()==="library", back=link("#collection/"+p+"/letters",library?"На полку":"На карту","btn soft");
  if(library) return shell(p,"Алиф и ба","Арабские буквы · На закладке",
    '<div class="book-spread">'+art("book","Разворот с изображением двери и закладкой")+'<div class="printed">'+WORD+'<small>дверь</small></div></div><div class="sound-row">'+playWord()+'</div><h2>Как узнать букву ба?</h2><p>У ба одна точка снизу. Найди её у первой буквы справа.</p><div class="actions">'+button("start","Повторить упражнение","letters")+back+reportLink(p)+'</div>');
  if(discovered)return shell(p,"Дверь найдена!","Двор букв · Прогулка",
    '<div class="word-scene"><div class="word-ink">'+WORD+'<small>дверь</small></div>'+art("door","Дверь теплицы")+'</div><div class="sound-row">'+playWord()+'</div><p>Этим словом можно назвать и дверь теплицы, и дверь твоего дома.</p><div class="actions">'+link("#place/"+p+"/letters","Продолжить прогулку")+back+reportLink(p)+'</div>');
  return shell(p,"В саду","Двор букв · Прогулка",'<div class="garden-scene">'+art("garden","Сад с деревом, фонтаном и теплицей")+
    [["tree","Дерево"],["water","Фонтан"],["door","Дверь теплицы"]].map(([v,label])=>'<button aria-label="'+label+'" class="garden-spot '+v+'" data-do="gardenSpot" data-value="'+v+'"><span>+</span></button>').join("")+'</div><section class="place-caption"><p class="kicker">Задание спутника</p><h2>Найди дверь теплицы</h2><p id="garden-hint" aria-live="polite">Коснись кружка рядом с дверью.</p></section><div class="actions">'+back+reportLink(p)+'</div>');
}
function reportSteps(ev) {
  const lesson=guidedNames.get(ev.type);
  if(lesson && Array.isArray(ev.answers)){
    const results=lesson.child.questions.map(question=>{
      const answer=ev.answers.find(a=>a.id===question.id);
      const choice=question.options.find(o=>o.id===answer?.choice);
      if(!choice)return "";
      return '<li><span>'+esc(question.title)+'</span><b>'+esc(choice.label)+' · '+(answer.assisted?'С подсказкой':'Самостоятельно')+'</b></li>';
    }).join("");
    return '<ul class="answer-report">'+results+'</ul><p><b>Применение в жизни</b><br>'+esc(lesson.home.prompt)+'</p>';
  }
  if(ev.type==="nature" && Object.hasOwn(PLANT_PREDICTIONS,ev.prediction))return '<ul class="answer-report"><li><span>Предположение</span><b>'+PLANT_PREDICTIONS[ev.prediction]+'</b></li><li><span>Сравнение листьев</span><b>'+(ev.compareHelp?'С подсказкой':'Самостоятельно')+'</b></li><li><span>Выбор ухода</span><b>'+(ev.careHelp?'С подсказкой':'Самостоятельно')+'</b></li></ul>';
  if(ev.type==="names" && ev.gifts===nameThreshold && Object.hasOwn(nameThanks,ev.thanks)){
    const details=Array.isArray(ev.giftIds)?RAHMAN.child.gifts.filter(g=>ev.giftIds.includes(g.id)).map(g=>g.label).join(", "):"";
    return '<ul class="answer-report"><li><span>Игра о благах</span><b>'+ev.gifts+' из '+nameThreshold+' картинок</b></li><li><span>Выбор в игре о благодарности</span><b>'+esc(nameThanks[ev.thanks])+'</b></li></ul>'+
      (details?'<small>'+esc(details)+'</small>':'')+'<p><b>Применение в жизни</b><br>'+esc(RAHMAN.home.prompt)+'</p>';
  }
  const unit=alphabetById.get(ev.type);
  if(!unit || ![WORD_LESSON,"alphabet-1"].includes(ev.lessonVersion) || !Array.isArray(ev.answers))return '';
  return '<ul class="answer-report">'+ev.answers.map((a,i)=>'<li><span>'+esc(unit.steps[i].proof)+'</span><b>'+(a.assisted?'С подсказкой':'Самостоятельно')+'</b></li>').join('')+'</ul>';
}
function weekReport(p) {
  const from=new Date();from.setHours(0,0,0,0);from.setDate(from.getDate()-6);
  const all=entries(p),week=all.filter(e=>e.time>=from.getTime()), units=new Set(week.filter(e=>ITEMS[e.type].course&&!all.some(older=>older.type===e.type&&older.time<from.getTime())).map(e=>e.type));
  const sessions=week.filter(e=>!ITEMS[e.type].course);
  const date=d=>new Intl.DateTimeFormat("ru",{day:"numeric",month:"long"}).format(d);
  return '<section class="headrow"><div><p class="kicker">Семейный кабинет · Отчёт</p><h1>Неделя семьи</h1><p>'+date(from)+' — '+date(new Date())+'</p></div>'+link("#family/"+p,"В кабинет родителя","btn soft")+'</section>'+
    profiles("report",p)+'<section class="section"><h2>Результаты · '+PEOPLE[p].name+'</h2><div class="grid"><div class="panel"><h3>Курсы</h3><strong class="stat">'+units.size+'</strong><p>Новых пройденных уроков за неделю</p></div><div class="panel"><h3>Сервисы</h3><strong class="stat">'+sessions.length+'</strong><p>Занятий в сервисах, включая практику дома</p></div></div></section>'+alphabetPanel(p,false)+'<section class="panel section"><h2>Занятия за неделю</h2>'+
    (week.length?week.map(e=>'<article class="journal-entry"><small>'+format(e.time)+' · '+activitySource(e)+'</small><h3>'+ITEMS[e.type].unit+'</h3><p>'+esc(e.result)+'</p>'+reportSteps(e)+(e.lessonVersion===WORD_LESSON?'<small>Награда · <span data-prize-name>'+currentTheme().award+'</span></small>':'')+'</article>').join(""):'<p class="muted">За этот период занятий пока нет.</p>')+'</section>'+(done(p,'names')?'<div class="actions section">'+link('#practice/'+p,'Практика дома','btn soft')+'</div>':'')+(done(p,'nature')?'<div class="actions section">'+link('#plantlog/'+p,'Дневник ростка','btn soft')+'</div>':'');
}
