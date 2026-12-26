const house = document.body.classList.contains('house');
const app = document.getElementById('phone');
const lessons = DATA.lessons;
const query = new URLSearchParams(location.search);
const key = 'zungara.reader.v2.' + (house ? 'house' : 'glass');
const empty = () => ({name:'', n:0, done:[], read:[[],[]], began:[], notes:[], stars:[], positions:{}, played:[[],[]], audioPos:[0,0], audioOK:[false,false], practice:[], last:'map'});
let s = empty();
if (!query.has('shot')) { try { Object.assign(s, JSON.parse(localStorage.getItem(key) || '{}')) } catch {} }
let screen='welcome', child='Алия', quiz='', message='', backToReading=false;
const save=()=>{ if(!query.has('shot')) {try{localStorage.setItem(key,JSON.stringify(s))}catch{}} };
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={book:'M3 4q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z M12 5v14',home:'m3 11 9-8 9 8 M5 10v10h5v-6h4v6h5V10',map:'m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15 M15 6v15',notes:'M5 3h14v18l-7-4-7 4z',star:'m12 3 2.6 5.5 6 .9-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.3-4.2 6-.9z',audio:'M4 14v-3a8 8 0 0 1 16 0v3 M4 13h3v7H4z M17 13h3v7h-3z',root:'M12 21v-9 M12 15l-6-6 M12 13l6-7 M4 3q7 0 6 7-6 0-6-7z M20 2q0 7-6 7 0-6 6-7z',sun:'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',arrow:'m9 5 7 7-7 7',back:'m14 5-7 7 7 7',check:'m4 12 5 5L20 6',lock:'M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3',person:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 8 0 0 1 16 0',sound:'M3 9h4l5-5v16l-5-5H3z M15 8q4 4 0 8 M18 5q6 7 0 14',tree:'M12 21v-7 M4 14l4-5H6l6-7 6 7h-2l4 5z',progress:'M4 19V10 M11 19V5 M18 19V2',heart:'M12 20l-7-7C-2 5 7-1 12 6c5-7 14-1 7 7z',feather:'M3 21l12-12 M7 17C5 7 14 2 21 3c0 10-5 16-14 14'};
const ic=(t)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[t]+'"/></svg>';
const b=(action,label,cls='btn',extra='')=>'<button class="'+cls+'" data-a="'+action+'" '+extra+'>'+label+'</button>';
const row=(action,title,sub,icon,mark='')=>b(action,'<span class="rowmark">'+ic(icon)+'</span><span class="desc"><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+ic(mark||'arrow'),'row');
const pic=(kind,file,overlay='')=>'<div class="picture '+kind+'"><img alt="" src="assets/'+file+'.jpg">'+overlay+'</div>';
const rule=(t)=>'<div class="eyebrow">'+t+'</div>';
const heading=(over,h)=>rule(over)+'<h1>'+esc(h)+'</h1>';
const note=(t)=>'<p class="sub">'+t+'</p>';
const section=(t,v='')=>'<div class="sectionhead"><h2>'+t+'</h2><small>'+v+'</small></div>';
const prog=(n,total)=>'<div class="progress"><div class="bar"><i style="width:'+Math.min(100,100*n/total)+'%"></i></div><span class="counter">'+n+' / '+total+'</span></div>';
const ln=()=>lessons[s.n], unlocked=i=>i===0||i===1&&s.done.includes(0), ready=()=>s.read[s.n].length===3||s.audioOK[s.n];
const sections=['lesson','root','practice'], labels=['Урок','Корень','Практика','Аудио'], icons=['book','root','sun','audio'];
const src=n=>n?'Пересказ смысла · Коран, 33:43':'Авторская редакция · Ибн аль-Каййим · атрибуция на сверке';
function nameRow(u,i){
 const status=s.done.includes(i)?'Изучено':s.began.includes(i)?'В процессе':unlocked(i)?'Доступно':'Закрыто';
 return b('unit-'+i,'<span class="number">'+(i+1).toString().padStart(2,'0')+'</span><span class="desc"><strong>'+esc(u.title)+'</strong><small>'+status+'</small></span>'+ic(status==='Изучено'?'check':unlocked(i)?'arrow':'lock'),'row '+(unlocked(i)?'current':''));
}
function mapImage(){return pic('mapPic',house?'house':'glass',house?b('unit-0',ic('book')+' Ар-Рахман','point first')+b('unit-1',ic(unlocked(1)?'book':'lock')+' Ар-Рахим','point second'):'');}
function hero(){return pic('hero',house?'room':'ribbon','<div class="ribbonAr" lang="ar" dir="rtl">'+ln().arabic+'</div><div class="legend">'+(s.n?'Милосердный':'Милостивый')+'</div>');}
function nav(){
 const entries=[['home','home','Главная'],['map','map','Карта'],['notes','notes','Цитатник'],['profileMenu','person','Профиль']];
 return '<nav class="nav">'+entries.map(([v,i,t])=>b(v,ic(i)+t,(v===screen||v==='map'&&['card',...sections,'audio','finish'].includes(screen))?'on':'')).join('')+'</nav>';
}
function stash(){const el=document.querySelector('main'); if(el&&sections.includes(screen))s.positions[s.n+'-'+screen]=el.scrollTop; const a=document.querySelector('audio');if(a&&Number.isFinite(a.duration)) audioUpdate(a); save();}
function go(v){stash(); screen=v;message='';if(['card',...sections,'audio'].includes(v))s.last=v;save();render();}
function enter(i){if(!unlocked(i)){message=i===1?'Сначала завершите «Ар-Рахман».':'Предварительный указатель. Урок будет добавлен позже.';render();return}stash();s.n=i;if(!s.began.includes(i))s.began.push(i);go('card');}
function render(){
 if(drawRevision())return;
 let h='',dock='',foot='',showNav=!!s.name,top='Книга имён',l=ln(),a=l.adult,q=a.quotes[0];
 const parts=a.sections, base=house?'house':'glass';
 if(screen==='welcome'){
  showNav=false;h='<div class="welcome">'+heading('Имена Аллаха','Книга имён')+pic('welcomePic',base)+'<div class="hadith"><p>«У Аллаха — девяносто девять имён, сто без одного…»</p><small>Аль-Бухари, 6410 · фрагмент хадиса</small></div></div>';
  dock=b('profile','Взрослый режим '+ic('arrow'))+b('kids','Детский режим','secondary'); 
 }else if(screen==='profile'){
  showNav=false;h=heading('Знакомство','Как к вам обращаться?')+pic('smhero',base)+note('Имя или псевдоним появится в вашем учебном профиле.')+'<label for="username" class="inline">Ваше имя</label><input class="nm" id="username" autocomplete="given-name" maxlength="40" placeholder="Введите имя" value="'+esc(s.name)+'">';
  dock=b('start','Открыть карту '+ic('arrow'));
 }else if(screen==='kids'){showNav=false;h=heading('Детский режим','Книга Алии и Юсуфа')+note('Здесь открыт просмотр взрослых концептов. Детский урок находится в отдельном макете проекта.');dock=b('welcome','К выбору режима');}
 else if(screen==='map'){
  h=heading('Книга имён · '+s.done.length+' из 99 изучено',house?'Дом чтения':'Карта имён')+mapImage()+section('Путь по именам','99 имён')+'<div class="namesList">'+DATA.units.map(nameRow).join('')+'</div>';
 }else if(screen==='home'){
  h=heading('Личный кабинет',s.name+', '+(house?'с возвращением':'добро пожаловать'))+mapImage()+section('Продолжить изучение')+row('resume',l.title,'Вернуться к текущему месту','book')+section('Мой путь',s.done.length+' из 99')+prog(s.done.length,99)+row('stars','Избранные имена','Сохранено · '+s.stars.length,'star')+row('progress','История обучения','Личный прогресс','progress');
 }else if(screen==='card'){
  h=rule('Карта имён  /  '+String(s.n+1).padStart(2,'0')+' из 99')+'<div class="lessonHead"><h1>'+l.title+'</h1>'+b('favorite',ic('star'),'action '+(s.stars.includes(s.n)?'selected':''),'aria-label="Избранное" aria-pressed="'+s.stars.includes(s.n)+'"')+'</div>'+hero()+'<p>'+esc(a.definition)+'</p><div class="shorts">'+b('sayname',ic('sound')+' Имя','mini')+b('saydef',ic('sound')+' Определение','mini')+'</div>'+section('Изучение',s.read[s.n].length+' / 3 прочитано')+'<div class="tiles">'+[...sections,'audio'].map((k,i)=>b(k,ic(icons[i])+'<span><strong>'+labels[i]+'</strong><small>'+(s.read[s.n].includes(k)||k==='audio'&&s.audioOK[s.n]?'Готово':['Значение имени','Разбор слова','Действие дня','Полная запись'][i])+'</small></span>','tile')).join('')+'</div>';
  dock=b('finish',s.done.includes(s.n)?'Имя изучено '+ic('check'):'Далее '+ic('arrow'),'btn',ready()||s.done.includes(s.n)?'':'disabled');foot=s.done.includes(s.n)?'Доступно для повторения':'Прочитайте три раздела или прослушайте весь урок';
 }else if(sections.includes(screen)){
  const part=parts.find(p=>p.id===screen);const idx=sections.indexOf(screen);let paragraphs=part.sourceText.split(/\n\s*\n/);
  h=heading(l.title+'  /  '+(idx+1)+' из 3',part.title)+(screen==='root'?'<div class="paper"><div class="arabic" lang="ar" dir="rtl">ر ح م</div></div>':'')+'<article class="prose">'+paragraphs.map((p,i)=>p.includes(q.text)&&q.sectionId===screen?'<div class="quote" id="sourceQuote"><p>'+esc(p)+'</p><span class="source">'+src(s.n)+'</span>'+b('store',ic('notes')+' '+(s.notes.includes(s.n)?'Открыть в цитатнике':'В цитатник'),'mini')+'</div>':p.length<70&&screen==='lesson'&&paragraphs.length>4?'<h2>'+esc(p)+'</h2>':'<p>'+esc(p)+'</p>').join('')+'</article>';
  if(screen==='practice')h+=b('practiceDone',ic('check')+' '+(s.practice.includes(s.n)?'Действие выполнено':'Отметить действие в жизни'),'secondary');
  h+='<div class="buttons">'+b('markRead',s.read[s.n].includes(screen)?'Продолжить '+ic('arrow'):'Прочитано '+ic('check'))+'</div>';
 }else if(screen==='audio'){
  h=heading(l.title,'Аудиоурок')+hero()+'<div class="audio"><strong>Полная запись</strong><div class="source">Урок, корень и практика</div><audio preload="metadata" controls src="assets/'+(s.n?'rahim-adult.mp3':'adult.mp3')+'"></audio></div>'+note(s.audioOK[s.n]?'Запись прослушана целиком.':'Вы можете поставить запись на паузу и вернуться к этому месту.')+row('lesson','Открыть текст','Читать урок','book');
  dock=s.audioOK[s.n]?nextDock('finish',[true,true,true],true,'Аудиоурок прослушан целиком'):b('card','К карточке имени');
 }else if(screen==='finish'){
  h=heading('Личный прогресс','Имя изучено')+hero()+section(l.title)+note('Результат сохранён в вашем профиле.')+prog(s.done.length,99)+section('Следующий шаг')+ (s.n===0?row('unit-1','Ар-Рахим','Второе имя теперь доступно','book'):row('progress','Мой прогресс','Два имени доступны для повторения','progress'));
  dock=b('map','Посмотреть на карте '+ic('arrow'));
 }else if(screen==='notes'||screen==='stars'){
  const isNotes=screen==='notes',items=isNotes?s.notes:s.stars;
  h=heading('Личная коллекция',isNotes?'Цитатник':'Избранные имена')+note(isNotes?'Отрывки, которые вы сохранили во время чтения.':'Имена, к которым вы хотите вернуться.');
  if(!items.length)h+='<div class="paper"><h2>Пока пусто</h2><p>'+ (isNotes?'В уроке нажмите «В цитатник» под выделенным абзацем.':'Нажмите звезду на карточке имени.')+'</p></div>';
  for(const n of items){const item=lessons[n];h+=isNotes?section(item.title)+'<div class="quote"><p>'+esc(item.adult.quotes[0].text)+'</p><span class="source">'+src(n)+'</span>'+b('anchor-'+n,'Открыть в уроке '+ic('arrow'),'mini')+'</div>':row('unit-'+n,item.title,'Открыть карточку','star');}
 }else if(screen==='profileMenu'||screen==='progress'){
  h=heading('Взрослый режим',screen==='progress'?'Мой прогресс':s.name)+section('Изучено имён',s.done.length+' из 99')+prog(s.done.length,99);
  if(screen==='profileMenu')h+=row('choose-mode','Сменить режим','Детский или взрослый','home')+row('progress','История','Пройденные уроки и повторение','progress')+row('stars','Избранные имена',s.stars.length+' сохранено','star')+row('family','Моя семья','Отчёты детей · демопример','person');
  else h+=(s.done.length?s.done.map(n=>row('unit-'+n,lessons[n].title,'Изучено · можно повторить','check')).join(''):'<div class="paper">Здесь появятся изученные имена.</div>')+row('test','Самопроверка',ln().title,'book');
 }else if(screen==='test'){
  h=heading('Самопроверка',l.title)+section('Как переводится это имя?')+[s.n?'Милосердный':'Милостивый','Царь','Творец'].map((v,i)=>b('answer-'+i,v,'choice')).join('')+(quiz?'<div class="quote">'+esc(quiz)+'</div>':'');
  dock=b('progress','К прогрессу');
 }else if(screen==='family'){
  h=heading('Семейный дневник','Моя семья')+note('Демонстрационные профили детей')+'<div class="pair buttons">'+['Алия','Юсуф'].map((n,i)=>b('child-'+i,n,n===child?'btn':'secondary')).join('')+'</div>'+section('Результат · '+child)+row('report',child==='Алия'?'Ар-Рахим':'Ар-Рахман','Открыть отчёт по уроку','book');
 }else if(screen==='report'){
  h=heading('Дневник · '+child,'Отчёт по уроку')+section(child==='Алия'?'Ар-Рахим':'Ар-Рахман')+'<div class="paper"><h2>Задание выполнено</h2><p>'+ (child==='Алия'?'Выбрала слова помощи и собрала три карандаша. Награда — «Доброе слово».':'Нашёл пять проявлений милости и выбрал картинку благодарности.')+'</p><small class="source">Пример результата ребёнка</small></div>';dock=b('family','К детям');
 }
 if(screen==='family'&&Object.keys(childDB).length){h=heading('Семейный дневник','Моя семья')+Object.keys(childDB).map((id,i)=>row('actual-child-'+i,id.slice(2),childDB[id].done.length+' из 99 изучено','person')).join('');}
 if(screen==='report'&&childDB['p:'+child]){const rec=childDB['p:'+child];h=heading('Дневник · '+esc(child),'Отчёт по играм')+lessons.map((u,n)=>section(u.title,rec.done.includes(n)?'Изучено':'')+note('Пройдено игр: '+rec.games[n].filter(Boolean).length+' из 2')).join('');}
 const back=['profile','kids','card',...sections,'audio','finish','stars','progress','test','family','report'].includes(screen);
 const headerButton=back?b('back',ic('back'),'mark','aria-label="Назад"'):'<span class="mark">'+ic(house?'tree':'book')+'</span>';
 app.innerHTML='<header class="top">'+headerButton+'<span class="brand">'+top+'</span>'+(showNav?b('profileMenu',ic('person'),'action','aria-label="Личный профиль"'):'')+'</header><main class="main">'+h+'</main>'+(message?'<div class="toast" role="status">'+esc(message)+'</div>':'')+(dock?'<div class="dock">'+dock+(foot?'<div class="footnote">'+foot+'</div>':'')+'</div>':'')+(showNav?nav():'');
 if(sections.includes(screen)){const main=document.querySelector('main');main.scrollTop=s.positions[s.n+'-'+screen]||0;if(backToReading){document.getElementById('sourceQuote')?.scrollIntoView({block:'center'});backToReading=false;}}
 const player=app.querySelector('audio');if(player)wireAudio(player);
}
function audioUpdate(a){
 const n=s.n, ranges=[...s.played[n]];for(let i=0;i<a.played.length;i++)ranges.push([a.played.start(i),a.played.end(i)]);ranges.sort((x,y)=>x[0]-y[0]);const merged=[];
 for(const r of ranges){const previous=merged.at(-1);if(previous&&r[0]<=previous[1]+.05)previous[1]=Math.max(previous[1],r[1]);else merged.push([...r]);}
 s.played[n]=merged;s.audioPos[n]=a.currentTime;
 if(Number.isFinite(a.duration)&&a.duration>1&&merged.length===1&&merged[0][0]<=.12&&merged[0][1]>=a.duration-.2)s.audioOK[n]=true;
 save();
}
function wireAudio(a){a.addEventListener('loadedmetadata',()=>{if(s.audioPos[s.n]>0&&!s.audioOK[s.n])a.currentTime=Math.min(s.audioPos[s.n],a.duration)});for(const e of ['timeupdate','pause','ended'])a.addEventListener(e,()=>{if(!a.isConnected)return;const had=s.audioOK[s.n];audioUpdate(a);if(!had&&s.audioOK[s.n]){const dock=app.querySelector('.dock');if(dock)dock.innerHTML=nextDock('finish',[true,true,true],true,'Аудиоурок прослушан целиком');}if(e==='ended'&&s.audioOK[s.n]){message='Запись прослушана целиком';render();}});}
function speak(name){if(name&&s.n===1){new Audio('assets/rahim-name.mp3').play().catch(()=>{message='Не удалось включить запись';render()});return}if(!window.speechSynthesis){message='Системная озвучка недоступна';render();return}window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(name?ln().title:ln().adult.definition);u.lang='ru-RU';u.onerror=()=>{message='Для озвучки нужен русский системный голос';render();};window.speechSynthesis.speak(u);}
function act(k){
 if(revisionAction(k))return;
 if(k.startsWith('actual-child-')){const id=Object.keys(childDB)[Number(k.slice(13))];if(id){child=id.slice(2);go('report')}return}
 if(k==='start'){const field=document.querySelector('#username');s.name=field.value.trim();if(!s.name){field.focus();field.setAttribute('placeholder','Укажите имя или псевдоним');return}return go('map');}
 if(k.startsWith('unit-'))return enter(Number(k.slice(5)));
 if(k==='resume')return go(s.last==='map'?'card':s.last);
 if(k==='favorite'){s.stars=s.stars.includes(s.n)?s.stars.filter(n=>n!==s.n):[...s.stars,s.n];save();render();return;}
 if(k==='sayname'||k==='saydef')return speak(k==='sayname');
 if(k==='markRead'){const idx=sections.indexOf(screen);if(!s.read[s.n].includes(screen))s.read[s.n].push(screen);return go(sections[idx+1]||'card');}
 if(k==='practiceDone'){if(!s.practice.includes(s.n))s.practice.push(s.n);stash();render();return}
 if(k==='store'){if(!s.notes.includes(s.n))s.notes.push(s.n);return go('notes');}
 if(k.startsWith('anchor-')){stash();s.n=Number(k.slice(7));backToReading=true;return go('lesson');}
 if(k==='finish'){if(!ready()&&!s.done.includes(s.n))return;if(!s.done.includes(s.n))s.done.push(s.n);return go('finish');}
 if(k==='test')quiz='';
 if(k.startsWith('answer-')){quiz=k==='answer-0'?'Верно. '+ln().title+' — '+(s.n?'Милосердный.':'Милостивый.'):'Попробуйте снова. Вспомните значение имени.';render();return;}
 if(k.startsWith('child-')){child=k==='child-0'?'Алия':'Юсуф';return go('family');}
 if(k==='back'){return go(({profile:'welcome',kids:'welcome',card:'map',finish:'map',lesson:'card',root:'card',practice:'card',audio:'card',stars:'profileMenu',progress:'profileMenu',test:'progress',family:'profileMenu',report:'family'})[screen]||'home');}
 return go(k);
}
app.addEventListener('click',e=>{const target=e.target.closest('[data-a]');if(target&&!target.disabled)act(target.dataset.a);});
window.addEventListener('pagehide',stash);
window.demoPreview=id=>{
 s=empty();s.name='Амин';screen=id;message='';backToReading=false;quiz='';child='Алия';
 if(id==='map2'){s.done=[0];s.read[0]=[...sections];s.began=[0];screen='map';}
 if(id==='rahim'){s.n=1;s.done=[0];s.began=[0,1];screen='card';}
 if(['practice','root','finish','progress','home','notes','lessonQuote','ready','report','stars','test'].includes(id))s.began=[0];
 if(id==='ready'||id==='finish'||id==='progress'){s.read[0]=[...sections];if(id==='ready')screen='card';else s.done=[0];}
 if(id==='notes')s.notes=[0];if(id==='emptyNotes')screen='notes';if(id==='stars')s.stars=[0];
 if(id==='lessonQuote'){screen='lesson';backToReading=true;}
 if(id==='home'){s.n=1;s.done=[0];s.last='lesson';}
 if(id==='welcome'||id==='profile')s.name='';
 render();
};
const basePreview=window.demoPreview;window.demoPreview=id=>{basePreview(id);revPreview(id);render()};
if(query.has('shot'))window.demoPreview(query.get('shot'));else render();
