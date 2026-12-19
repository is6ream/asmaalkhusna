"use strict";

const CATALOG_ART = "assets/family/catalog/";
const COURSES = {
  names: { title: "Имена Аллаха", subtitle: "От Ар-Рахмана до Ас-Сабура", audience: ["kids", "adults"], description: "У каждого имени своя история и две игры для ребёнка. Взрослый может прочитать или послушать каждый урок и сохранить выбранный абзац." },
  letters: { title: "Арабские буквы", subtitle: "От алифа до йа", audience: ["kids"], description: "Ребёнок знакомится с двумя буквами за урок, слушает их названия и находит буквы в словах." },
  nature: { title: "Мир вокруг нас", subtitle: "Что нужно растению?", audience: ["kids"], description: "Ребёнок сделает предположение, сравнит листья двух ростков и выберет уход. После урока семья сможет вести дневник собственного растения." },
  stories: { title: "Истории и поступки", subtitle: "Как поступит герой?", audience: ["kids"], description: "В планах курса — короткие истории с выбором продолжения. Семья сможет обсудить, почему герой сделал свой выбор." },
};
const SOURCES = {kids:"Детям", adults:"Взрослым", all:"Для всех"};
const liveCourse = slug => Object.hasOwn(ITEMS,slug) && ITEMS[slug].course;
const catalogImage = (key,alt="") => '<img src="'+CATALOG_ART+key+'.jpg" alt="'+esc(alt)+'">';

function courseCard(slug,p) {
  const c=COURSES[slug];
  return '<a class="course-cover" href="#course/'+p+'/'+slug+'"><div class="cover-art">'+
    catalogImage((themeKey()==="library"?"spines-":"")+slug)+'</div><div class="cover-label"><h3>'+c.title+
    '</h3><small>'+(liveCourse(slug)?c.subtitle+(slug==="names"?" · "+nameLessons.length+" уроков":slug==="letters"?" · 14 уроков":" · 1 урок"):"В планах")+'</small></div></a>';
}
function serviceLinks(p) {
  const links=[
    ["♪","Аудиотека","Истории для слушания","#service/"+p+"/audio"],
    ["↻","Повторение","Игры с буквами","#service/"+p+"/review"],
    ["⌂","Практика дома","Разговор после урока","#practice/"+p],
    ["❝","Цитатник","Сохранённое взрослым","#adult/quotes"],
  ];
  return '<div class="service-links">'+links.map(([icon,title,about,url])=>
    '<a href="'+url+'"><span class="service-icon" aria-hidden="true">'+icon+'</span><span><b>'+title+'</b><small>'+about+'</small></span></a>'
  ).join("")+'</div>';
}
function platformHome(p) {
  const library=themeKey()==="library", cards=Object.keys(COURSES).map(s=>courseCard(s,p)).join("");
  return '<section class="home-feature '+(library?'shelf-feature':'campus-feature')+'">'+art(themeKey(),"")+
    '<div><p class="kicker">'+(library?'Арабские буквы · 28 букв':'Для детей и взрослых')+'</p><h1>'+
    (library?'Библиотека':'Кампус знаний')+'</h1><p>'+(library?'Знакомься с буквами и находи их в словах.':'Выберите, что изучить сегодня.')+
    '</p>'+link(library?'#course/'+p+'/letters':'#catalog/'+p,library?'Открыть курс →':'Выбрать курс →')+'</div></section>'+
    '<section class="section"><div class="headrow"><h2>Курсы платформы</h2>'+link('#catalog/'+p,'Весь каталог →','back')+
    '</div><div class="course-covers">'+cards+'</div></section><section class="section"><h2>Сервисы платформы</h2>'+
    serviceLinks(p)+'</section><section class="section"><div class="headrow"><h2>Моя семья</h2>'+
    link('#family/'+p,'Кабинет родителя →','back')+'</div>'+profiles("family",p)+'</section>';
}
function catalog(p,filter) {
  if(!Object.hasOwn(SOURCES,filter))filter="all";
  const cards=Object.entries(COURSES).filter(([,c])=>filter==="all"||c.audience.includes(filter)).map(([slug])=>courseCard(slug,p));
  return '<div class="catalog-intro">'+link('#home/'+p,'← На главную','back')+'<h1>Каталог</h1></div>'+
    '<nav class="audience-tabs" aria-label="Для кого курс">'+["all","kids","adults"].map(key=>
      '<a href="#catalog/'+p+'/'+key+'" '+(key===filter?'aria-current="page"':'')+'>'+SOURCES[key]+'</a>').join("")+
    '</nav><section class="section"><h2>Курсы</h2><div class="course-covers">'+cards.join("")+
    '</div></section><section class="section"><h2>Общие сервисы</h2>'+serviceLinks(p)+'</section>';
}
function learnerActions(p,slug) {
  const item=ITEMS[slug],d=read(key(p,slug)),inProgress=d&&!read("event."+d.id);
  const name=PEOPLE[p].name;
  return '<section class="learner-actions"><h2>Для кого занятие?</h2>'+profiles(item.course?"course":"service",p,guidedNames.has(slug)?"/names/"+slug:alphabetById.has(slug)?"/letters/"+slug:"/"+slug)+
    '<div class="actions">'+button("start",(inProgress?'Продолжить':done(p,slug)?'Повторить':'Начать')+' · '+name,slug)+
    link('#family/'+p+'/'+slug,'Назначить задание','btn soft')+'</div></section>';
}
function entryDetail(p,slug,isCourse,lessonId) {
  const c=isCourse?COURSES[slug]:ITEMS[slug], live=!isCourse||liveCourse(slug);
  const visual=isCourse?catalogImage((themeKey()==="library"?'spines-':'')+slug):'<img src="'+SKY+'route/'+(slug==="audio"?'kitten':'repeat')+'.webp" alt="">';
  if(slug==="letters")return alphabetCourse(p,lessonId,visual);
  if(slug==="names"){
    const selected=guidedNames.get(lessonId)||RAHMAN;
    return '<div class="catalog-intro">'+link('#catalog/'+p,'← В каталог','back')+'</div><article class="catalog-detail"><div class="detail-cover">'+visual+'</div><div class="detail-body"><p class="kicker">Курс · '+nameLessons.length+' уроков</p><h1>Имена Аллаха</h1><p>'+esc(c.description)+'</p></div></article>'+
      '<section class="learner-actions"><h2>'+esc(selected.title)+'</h2>'+link(adultUrl(selected,"lesson"),"Открыть взрослый урок →","back")+
      '</section>'+learnerActions(p,nameActivity(selected))+
      '<details class="learner-actions unit-picker" open><summary>Выбрать урок</summary><label class="field">Номер или имя<input type="search" data-name-search placeholder="Например, 12 или Аль-Бари"></label><p data-search-status role="status"></p><nav aria-label="Уроки курса">'+
      nameGroups((l,i)=>'<a href="#course/'+p+'/names'+(i?'/'+l.lessonId:'')+'" '+(l===selected?'aria-current="page"':'')+' data-name-option="'+esc((i+1)+' '+l.title+' '+l.arabic)+'">'+(i+1)+'. '+esc(l.title)+'</a>',nameLessons.indexOf(selected))+'</nav></details>';
  }
  return '<div class="catalog-intro">'+link('#catalog/'+p,'← В каталог','back')+'</div><article class="catalog-detail">'+
    '<div class="detail-cover">'+visual+'</div><div class="detail-body"><p class="kicker">'+
    (isCourse?live?'Курс · 1 пробный урок':'Курс в планах':'Сервис')+'</p><h1>'+c.title+'</h1><h2>'+
    (isCourse?c.subtitle:c.unit)+'</h2><p>'+esc(isCourse?c.description:c.detail)+'</p>'+
    '</div></article>'+
    (live?learnerActions(p,slug):'<div class="actions section">'+link('#catalog/'+p,'К доступным курсам','btn soft')+'</div>');
}
function homePractice(p) {
  const event=read("event.home-rahman-"+p);
  const person=PEOPLE[p];
  const open=done(p,"names");
  return '<div class="catalog-intro">'+link('#family/'+p,'← В кабинет родителя','back')+'<h1>Практика дома</h1></div>'+
    '<article class="practice-card">'+catalogImage("practice-"+themeKey(),"Мама и ребёнок вместе")+
    '<div><p class="kicker">'+person.name+' · Имена Аллаха</p><h2>Что хорошего было сегодня?</h2>'+
    '<p>Перед сном вспомните с ребёнком одно благо за день. Начните со своего примера и дайте ребёнку время ответить.</p>'+
    '<blockquote>'+esc(RAHMAN.home.prompt)+'</blockquote>'+
    (event?'<p class="word-feedback positive">Разговор отметили в семье · '+format(event.time)+'</p>'+reportLink(p)
      :open?'<p class="muted">После разговора родитель может добавить отметку в дневник.</p>'+button("confirmPractice","Мы поговорили")
      :'<p class="muted">Отметка станет доступна после детского урока «Ар-Рахман».</p>'+link('#course/'+p+'/names','Открыть урок'))+
    '</div></article>'+link('#plantlog/'+p,'Наблюдение за растением →','back');
}
function confirmPractice(p) {
  if(!done(p,"names"))return;
  const id="home-rahman-"+p;
  if(!read("event."+id))save("event."+id,{id,...nameMetadata,profile:p,type:"homePractice",source:RAHMAN.home.actor,time:Date.now(),task:null,result:"Родитель отметил разговор о благодарности после урока «Ар-Рахман»."});
  render();
}
