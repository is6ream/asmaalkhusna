"use strict";

const nameSteps = Object.fromEntries(RAHMAN.child.steps.map(step => [step.id, step]));
const guidedNames = new Map(nameLessons.filter(lesson=>lesson.child.questions).map(lesson=>[lesson.lessonId,lesson]));
const nameActivities = nameLessons.map(nameActivity);
const nameActivitySet = new Set(nameActivities);
function completedNames(p) {
  return new Set(entries(p).map(event=>event.type).filter(unit=>nameActivitySet.has(unit)));
}
function nameGroups(renderItem, openIndex=0) {
  let html="";
  for(let i=0;i<nameLessons.length;i+=10){
    const group=nameLessons.slice(i,i+10);
    html+='<details class="names-group" '+(i<=openIndex&&openIndex<i+10?'open':'')+'><summary>Имена '+(i+1)+'–'+(i+group.length)+'</summary><div class="name-list">'+group.map((lesson,j)=>renderItem(lesson,i+j)).join("")+'</div></details>';
  }
  return html;
}
function nameCollectionUrl(p) { return "#namecollection/"+p; }
function nameShelf(p, focusId) {
  const completed=completedNames(p), library=themeKey()==="library";
  const ix=Math.max(0,nameLessons.findIndex(l=>l.lessonId===focusId));
  return shell(p,library?"Моя книга имён":"Моя тропа имён","Имена Аллаха · Коллекция",
    '<p>'+(completed.size===nameLessons.length?'Все имена изучены. Можно вернуться к любой карточке.':'Открыто карточек: '+completed.size+' из '+nameLessons.length)+'</p>'+
    nameGroups((l,i)=>{
      const title=(i+1)+'. '+esc(l.title);
      if(!completed.has(nameActivity(l)))return '<span class="locked-name">'+title+' <small>Впереди</small></span>';
      const url="#namecard/"+p+(l===RAHMAN?"":"/"+l.lessonId);
      return '<a class="earned-name" href="'+url+'" '+(l.lessonId===focusId?'aria-current="true"':'')+'>'+title+' <small>Открыть →</small></a>';
    },ix)+link("#child/"+p,"В мой кабинет","btn soft"));
}
function courseMilestone(p) {
  const count=completedNames(p).size;
  return '<p class="note" role="status">'+(count===nameLessons.length?"Курс пройден! Открыты все "+count+" имён.":"Изучено имён: "+count+" из "+nameLessons.length+".")+'</p>';
}
function nameActivity(lesson) { return lesson===RAHMAN ? "names" : lesson.lessonId; }
function nextNameButton(lesson) {
  const next=nameLessons[nameLessons.indexOf(lesson)+1];
  return next ? button("start","Следующий урок · "+esc(next.title),nameActivity(next)) : "";
}
const nameMedia = Object.fromEntries(nameLessons.flatMap(lesson=>lesson.media).map(item=>[item.id,item]));
const nameSources = Object.fromEntries(NAME_COURSE.sources.map(item => [item.id, item]));
const nameMetadata = {courseId: RAHMAN.courseId, lessonId: RAHMAN.lessonId, revision: RAHMAN.revision};
const nameThreshold = RAHMAN.child.completion.uniqueGifts;
const nameSymbols = {apple:"🍎", rain:"🌧️", hug:"🫂", cat:"🐈", bed:"🛏️", mother:"♥", toy:"🧸", food:"🍎", sun:"☀"};
const nameThanks = Object.fromEntries(RAHMAN.child.thanks.map(item => [item.id, item.label]));
function lessonMeta(lesson) {
  return {courseId:lesson.courseId,lessonId:lesson.lessonId,revision:lesson.revision};
}
function adultKey(lesson) { return "adult."+lesson.lessonId+"."+lesson.revision; }
function originalNameEdition(lesson) { return lesson===RAHMAN && lesson.revision==="ru-draft-01"; }
function adultUrl(lesson,page,quote="") {
  return "#adult/"+(lesson===RAHMAN?"":lesson.lessonId+"/")+page+(quote?"/"+quote:"");
}

function nameArabic(lesson=RAHMAN) {
  return '<bdi class="ar big" lang="ar" dir="rtl">'+esc(lesson.arabic)+'</bdi>';
}
function nameCardArt() {
  return catalogImage(themeKey()==="library"?"spines-names":"names","");
}
function nameChoice(item, action, selected) {
  return '<button type="button" class="choice" data-do="'+action+'" data-value="'+esc(item.id)+'" aria-pressed="'+selected+'"><span class="symbol" aria-hidden="true">'+nameSymbols[item.id]+'</span>'+esc(item.label)+(selected?' ✓':'')+'</button>';
}
function nameGameProgress(completed) {
  return '<div class="name-game-progress"><span>Игры · '+completed+' из 2</span><progress max="2" value="'+completed+'" aria-label="Завершено игр"></progress></div>';
}
function nameGifts(p,d) {
  const groups=p==="alia"?[RAHMAN.child.gifts.slice(0,3),RAHMAN.child.gifts.slice(3)]:[RAHMAN.child.gifts];
  const group=Math.min(d.giftGroup || 0,groups.length-1);
  const last = nameMedia[d.lastGift];
  const ready=d.picks.length>=nameThreshold;
  const tabs=groups.length===1?"":'<div class="name-groups" aria-label="Группы картинок">'+groups.map((items,i)=>
    '<button type="button" class="btn soft" data-do="giftGroup" data-value="'+i+'" aria-pressed="'+(i===group)+'">Картинки '+(i===0?'1–3':'4–5')+'</button>').join("")+'</div>';
  return shell(p,esc(nameSteps.gifts.title),"Первая игра",
    nameGameProgress(ready?1:0)+'<p>'+esc(nameSteps.gifts.voice)+'</p>'+playBtn("find","Послушать задание")+tabs+
    '<div class="choices">'+groups[group].map(item=>nameChoice(item,"gift",d.picks.includes(item.id))).join("")+'</div>'+
    (last?'<p class="note" role="status">'+esc(last.text)+'</p>':'')+'<p aria-live="polite">Найдено '+d.picks.length+' из '+nameThreshold+'</p>'+
    '<button class="btn" data-do="next" '+(ready?'':'disabled')+'>Ко второй игре →</button>');
}
function nameLesson(p,d) {
  const library=themeKey()==="library";
  const buddy=read("friend."+p);
  if(d.step===0) return shell(p,esc(nameSteps.map.title),library?"Библиотека · Книга имён":"Кампус · Сад открытий",
    '<div class="name-cover">'+nameCardArt()+'</div><p>'+(library?'Открой первую страницу книги имён.':esc(nameSteps.map.voice))+'</p>'+button("next",esc(RAHMAN.title)+" →","","btn gold"));
  if(d.step===1&&!buddy) return friends(p);
  if(d.step<=2) return shell(p,esc(RAHMAN.title),esc(nameSteps.card.title),
    '<div class="friendline"><img src="'+SKY+'characters/'+(buddy||"bird")+'.webp" alt=""><div><small>Твой спутник · '+(FRIENDS[buddy]||FRIENDS.bird)+'</small><p>'+nameArabic()+'</p></div></div>'+
    '<p>'+esc(RAHMAN.child.definition)+'</p><div class="actions">'+playBtn("intro")+button("story","К истории →")+'</div>');
  if(d.step===3) return shell(p,esc(nameSteps.story.title),"История",
    '<img class="art" src="'+SKY+'route/kitten.webp" alt="Алия в саду рядом с кошкой"><p>'+esc(nameSteps.story.voice)+'</p><div class="actions">'+playBtn("story")+button("next","К игре →")+'</div>');
  if(d.step===4) return nameGifts(p,d);
  return shell(p,esc(nameSteps.thanks.title),"Вторая игра",nameGameProgress(d.thank?2:1)+'<p>'+esc(nameSteps.thanks.voice)+'</p>'+playBtn("thank","Послушать задание")+
    '<div class="choices">'+RAHMAN.child.thanks.map(item=>nameChoice(item,"thank",d.thank===item.id)).join("")+'</div>'+
    (d.thank?'<p class="callout">'+esc(nameMedia.thanks.text)+'</p>':'')+'<button class="btn" data-do="endNames" '+(d.thank?'':'disabled')+'>Далее · получить награду</button>');
}
function handleName(action,value,d) {
  if(action==="next"&&(d.step===0 || d.step===3 || (d.step===4&&d.picks.length>=nameThreshold))) changeDraft({step:d.step+1});
  if(action==="story"&&(d.step===1||d.step===2)) changeDraft({step:3});
  if(d.step===4&&action==="giftGroup"&&["0","1"].includes(value)) changeDraft({giftGroup:Number(value)});
  if(d.step===4&&action==="gift"){
    const gift=RAHMAN.child.gifts.find(item=>item.id===value);
    if(!gift)return;
    const picks=[...new Set([...d.picks,value])];
    const firstGroup=RAHMAN.child.gifts.slice(0,3);
    const advance=profile==="alia"&&picks.length>d.picks.length&&firstGroup.every(item=>picks.includes(item.id))&&picks.length===firstGroup.length;
    changeDraft({picks,lastGift:gift.audio,giftGroup:advance?1:d.giftGroup||0});
    speak(gift.audio);
  }
  if(d.step===5&&action==="thank"&&Object.hasOwn(nameThanks,value)){
    changeDraft({thank:value});speak("thanks");
  }
  if(d.step===5&&action===RAHMAN.child.completion.action&&d.picks.length===nameThreshold&&Object.hasOwn(nameThanks,d.thank)){
    finish("Пройдены обе игры об Ар-Рахмане. Карточка добавлена в коллекцию.",
      {...nameMetadata,gifts:d.picks.length,giftIds:d.picks,thanks:d.thank,awardId:RAHMAN.child.completion.awardId});
  }
}
function nameReward(p,event) {
  const library=themeKey()==="library";
  return shell(p,library?"В книге открылась страница!":"В саду расцвёл цветок!",event.task?"Задание родителя выполнено":"Имена Аллаха · Урок завершён",
    '<div class="name-cover">'+(library?nameCardArt():'<img src="'+SKY+'reward.webp" alt="Цветок в саду">')+'</div><h2>'+esc(RAHMAN.title)+'</h2><p>'+esc(nameSteps.award.voice)+'</p>'+
    courseMilestone(p)+'<div class="actions">'+link("#namecard/"+p,library?"Посмотреть страницу на полке":"Посмотреть цветок в саду")+reportLink(p)+link("#child/"+p,"В мой кабинет","btn soft")+'</div>'+
    '<div class="actions">'+nextNameButton(RAHMAN)+link("#practice/"+p,"Практика дома","back")+'</div>');
}
function nameCollection(p) {
  const library=themeKey()==="library";
  return shell(p,esc(RAHMAN.title),library?"Моя полка · Книга имён":"Мой сад · Коллекция имён",
    '<div class="name-cover">'+(library?nameCardArt():'<img src="'+SKY+'reward.webp" alt="Цветок открыт на карте сада">')+'</div><div class="recall-name">'+nameArabic()+'</div><p>'+esc(RAHMAN.child.definition)+'</p>'+
    playBtn("intro","Послушать ещё раз")+'<div class="actions">'+nextNameButton(RAHMAN)+(childEntryProfile?"":link("#practice/"+p,"Обсудить с родителем","btn soft"))+reportLink(p)+link("#child/"+p,"В мой кабинет","back")+'</div>');
}

function pencilScene() {
  return '<div class="pencil-scene" role="img" aria-label="Три цветных карандаша на листе бумаги"><div class="drawing-paper"><span>✿</span></div><i></i><i></i><i></i></div>';
}
function storyScene(lesson) {
  if(lesson.child.scene==="album")return '<div class="album-scene" aria-hidden="true"><div class="name-folio"><bdi lang="ar" dir="rtl">'+esc(lesson.arabic)+'</bdi></div></div>';
  if(lesson.child.scene==="books") return '<div class="book-scene" role="img" aria-label="Раскрытая книга о птицах с рисунком на левой странице"><div class="bird-book"><img src="'+SKY+'characters/bird.webp" alt=""><i></i></div></div>';
  return pencilScene();
}
function guidedLesson(p,d,lesson) {
  const c=lesson.child;
  const stage="Имена Аллаха · Урок "+(nameLessons.indexOf(lesson)+1)+" из "+nameLessons.length;
  if(d.step===0){
    const friend=read("friend."+p);
    return shell(p,esc(lesson.title),stage,'<div class="name-cover">'+nameCardArt()+'</div>'+nameArabic(lesson)+
      '<p>'+esc(c.definition)+'</p>'+(FRIENDS[friend]?'<small>Твой спутник · '+esc(FRIENDS[friend])+'</small>':'')+
      '<div class="actions">'+playBtn(c.tracks.intro,"Послушать карточку")+button("guidedNext","К истории →")+'</div>');
  }
  if(d.step===1)return shell(p,esc(c.storyTitle),stage,storyScene(lesson)+'<p>'+esc(c.story)+'</p><div class="actions">'+
    playBtn(c.tracks.story,"Послушать историю")+button("guidedNext","К игре →")+'</div>');
  const index=d.step-2, question=c.questions[index];
  const canPick=index!==0 || d.listened || d.usedHint;
  const options=question.options.map(option=>
    '<button type="button" class="word-choice" data-do="guidedPick" data-value="'+esc(option.id)+'" aria-pressed="'+(d.choice===option.id)+'" '+(!canPick||d.correct?'disabled':'')+'>'+esc(option.label)+'</button>').join("");
  const listen=index===0?button("guidedListen","▷ Послушать имя","","btn soft"):playBtn(c.tracks.options,"Послушать варианты");
  const help=index===0?"Показать подсказку текстом":"Подсказка";
  const feedback=d.correct?'<p class="word-feedback positive" role="status">'+esc(question.feedback)+'</p>':
    d.usedHint?'<p class="word-feedback" role="status">'+esc(question.hint)+'</p>':'';
  return shell(p,esc(question.title),"Игра "+(index+1)+" из 2",nameGameProgress(index+(d.correct?1:0))+
    (index===1?storyScene(lesson):'')+'<p>'+esc(question.prompt)+'</p><div class="actions">'+listen+
    (d.correct?'':button("guidedHint",help,"","btn soft"))+'</div><div class="word-options">'+options+'</div>'+feedback+
    (d.correct?button("guidedNext",index===0?"Ко второй игре →":"Получить награду"):''));
}
function handleGuidedName(action,value,d,lesson) {
  if(d.step<2){
    if(action==="guidedNext")changeDraft({step:d.step+1});
    return;
  }
  const ix=d.step-2,question=lesson.child.questions[ix];
  if(!question)return;
  if(action==="guidedListen"&&ix===0){
    changeDraft({listened:true});speak(lesson.child.tracks.cue);return;
  }
  if(action==="guidedHint"&&!d.correct){changeDraft({usedHint:true});return;}
  if(action==="guidedPick"&&!d.correct&&question.options.some(o=>o.id===value)&&(ix>0||d.listened||d.usedHint)){
    if(value===question.answer)changeDraft({choice:value,correct:true});
    else changeDraft({choice:value,usedHint:true});
    return;
  }
  if(action==="guidedNext"&&d.correct){
    const answers=[...(d.answers||[]),{id:question.id,choice:d.choice,assisted:!!d.usedHint}];
    if(ix===0)changeDraft({step:3,answers,choice:null,correct:false,usedHint:false});
    else finish("Завершены две игры об имени "+lesson.title+".",{...lessonMeta(lesson),answers,awardId:lesson.child.awardId});
  }
}
function guidedReward(p,lesson,collection=false) {
  const library=themeKey()==="library";
  const award=lesson.child.rewards[themeKey()];
  return shell(p,esc(collection?lesson.title:award.title),collection?(library?"Моя полка · Книга имён":"Мой сад · Коллекция имён"):"Имена Аллаха · Урок пройден",
    storyScene(lesson)+(collection?nameArabic(lesson)+'<p>'+esc(lesson.child.definition)+'</p>'+playBtn(lesson.child.tracks.intro,"Послушать ещё раз"):
    '<p>'+esc(award.body)+'</p>')+courseMilestone(p)+'<div class="actions">'+(collection?button("start","Повторить урок",nameActivity(lesson),"btn soft"):
    link(lesson.child.scene==="album"?nameCollectionUrl(p)+"/"+lesson.lessonId:"#namecard/"+p+"/"+lesson.lessonId,esc(award.open)))+
    (collection?link(nameCollectionUrl(p)+"/"+lesson.lessonId,library?"К книге имён":"На тропу имён","btn soft"):"")+
    nextNameButton(lesson)+reportLink(p)+link("#child/"+p,"В мой кабинет","btn soft")+'</div>');
}
function adultProgress(lesson) {
  const key=adultKey(lesson)+".progress";
  const stored=read(key);
  if(stored)return stored;
  const legacy=originalNameEdition(lesson)?read("adult.progress"):null;
  const pages=Array.isArray(legacy?.pages)?lesson.adult.completion.allRead.filter((_,i)=>legacy.pages.includes(i)):[];
  const state={...lessonMeta(lesson),pages,audio:!!legacy?.audio,finished:!!legacy?.finished};
  if(legacy)save(key,state);
  return state;
}
function adultReady(lesson,state) {
  return state.audio||lesson.adult.completion.allRead.every(id=>state.pages.includes(id));
}
function quoteKey(lesson,q) { return adultKey(lesson)+".quote."+q.id; }
function saveNameQuote(lesson,q) {
  const entry={...lessonMeta(lesson),quoteId:q.id,sectionId:q.sectionId,source:q.source,sourceEdition:q.sourceEdition,text:q.text};
  save(quoteKey(lesson,q),entry);
  return entry;
}
function savedNameQuote(lesson,q) {
  const saved=read(quoteKey(lesson,q));
  if(saved)return saved;
  if(originalNameEdition(lesson)&&q===RAHMAN.adult.quotes[0]&&read("adult.quote"))return saveNameQuote(lesson,q);
  return null;
}
function quoteSource(q) {
  const source=nameSources[q.source];
  return '<p class="quiet"><a class="back" href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+'</a> · '+esc(q.sourceEdition==="author-v2"?"Авторская редакция 2":q.sourceEdition)+'</p>';
}
function adultReading(lesson,section) {
  const quotes=lesson.adult.quotes.filter(q=>q.sectionId===section.id);
  const paragraphs=section.sourceText.split(/\n\s*\n/);
  return paragraphs.map(text=>{
    const q=quotes.find(item=>item.text===text);
    if(!q)return '<p>'+esc(text)+'</p>';
    return '<div class="name-excerpt" id="excerpt-'+esc(q.id)+'" tabindex="-1"><blockquote>'+esc(q.text)+'</blockquote>'+quoteSource(q)+
      button("quote",savedNameQuote(lesson,q)?"✓ Сохранено в цитатнике":"В цитатник",q.id,"btn soft")+'</div>';
  }).join("")+(section.sources||[]).map(id=>'<a class="back" target="_blank" rel="noopener noreferrer" href="'+esc(nameSources[id].url)+'">'+esc(nameSources[id].title)+'</a>').join(' · ');
}
function adult(lesson,page) {
  const adultSections=lesson.adult.sections;
  const tabs=[...adultSections.map(s=>[s.id,s.title]),["sound","Аудио"],["quotes","Цитатник"]];
  const active=tabs.some(([id])=>id===page)?page:tabs[0][0];
  const state=adultProgress(lesson);
  const ix=adultSections.findIndex(s=>s.id===active);
  let body;
  if(ix>=0){
    const section=adultSections[ix];
    body='<h2>'+esc(section.title)+'</h2><div class="adultcopy">'+adultReading(lesson,section)+'</div><div class="actions">'+
      button("markRead",state.pages.includes(section.id)?"Прочитано ✓":"Отметить прочитанным",String(ix))+'</div>';
  }else if(active==="sound"){
    const track=nameMedia[lesson.adult.audio];
    body='<h2>Полный аудиоурок</h2><p>'+esc(adultSections.map(s=>s.title).join(" · "))+'</p><audio controls data-track="adult" '+(track.bank?'data-voice="'+esc(track.id)+'"':'src="'+esc(track.demoPath)+'"')+'></audio><p id="audio-status" role="status">'+(state.audio?"Прослушано полностью.":"")+'</p>';
  }else{
    const saved=nameLessons.flatMap(unit=>unit.adult.quotes.map(q=>({unit,q:savedNameQuote(unit,q)}))).filter(row=>row.q);
    body='<h2>Личный цитатник</h2>'+(saved.length?saved.map(({unit,q})=>'<article><h3>'+esc(unit.title)+'</h3><blockquote>'+esc(q.text)+'</blockquote>'+quoteSource(q)+
      link(adultUrl(unit,q.sectionId,q.quoteId),'Вернуться к абзацу','btn soft')+'</article>').join(""):'<p>Откройте «Урок» и сохраните выделенный абзац.</p>'+link(adultUrl(lesson,'lesson'),'К чтению','btn soft'));
  }
  const position=nameLessons.indexOf(lesson);
  const previous=nameLessons[position-1], next=nameLessons[position+1];
  const finished=nameLessons.filter(unit=>adultProgress(unit).finished).length;
  const neighbors=(previous?link(adultUrl(previous,"lesson"),"Предыдущий урок · "+esc(previous.title),"btn soft"):"")+
    (next?link(adultUrl(next,"lesson"),"Следующий урок · "+esc(next.title),"btn soft"):"");
  return hero("Моё обучение",esc(lesson.title),"Имена Аллаха · урок "+(nameLessons.indexOf(lesson)+1)+" из "+nameLessons.length)+
    '<section class="lesson"><div class="feature">'+nameArabic(lesson)+'<p>'+esc(lesson.adult.definition)+'</p></div><nav class="tabs" aria-label="Разделы урока">'+
    tabs.map(([id,title])=>'<a href="'+adultUrl(lesson,id)+'" '+(id===active?'aria-current="page"':'')+'>'+esc(title)+'</a>').join("")+'</nav>'+body+
    '<div class="section note"><p>'+(state.finished?'Урок пройден.':adultReady(lesson,state)?'Урок готов к завершению.':'Прочитано разделов: '+state.pages.length+' из '+lesson.adult.completion.allRead.length+'. Можно также прослушать полный аудиоурок.')+'</p><p>'+(finished===nameLessons.length?'Курс пройден!':"Пройдено уроков: "+finished+" из "+nameLessons.length)+ '</p>'+
    (adultReady(lesson,state)&&!state.finished?button("endAdult","Далее · завершить"):'')+'</div><div class="actions">'+neighbors+'</div><p class="quiet">Демонстрационная редакция · текст и озвучка на сверке.</p>'+(lesson===RAHMAN?link(LEGACY_A,"Расширенный курс и тест →","back"):"")+'</section>';
}
function handleAdult(lesson,action,value) {
  const state=adultProgress(lesson);
  const adultSections=lesson.adult.sections, key=adultKey(lesson)+".progress";
  if(action==="quote"){
    const q=lesson.adult.quotes.find(item=>item.id===value);
    if(!q)return;
    if(!savedNameQuote(lesson,q))saveNameQuote(lesson,q);
    render();notice("Абзац сохранён в цитатник.");
  }
  if(action==="markRead"){
    const ix=Number(value),section=adultSections[ix];
    if(!section)return;
    if(!state.pages.includes(section.id))state.pages.push(section.id);
    save(key,state);
    if(adultSections[ix+1])go(adultUrl(lesson,adultSections[ix+1].id).slice(1));
    else render();
  }
  if(action==="endAdult"&&adultReady(lesson,state)){
    save(key,{...state,finished:true});render();notice("Урок пройден.");
  }
}
