function glassIcon(id){return '<img class="glass-icon" alt="" aria-hidden="true" src="assets/glass/'+id+'.png">';}
const activeTheme=document.body.dataset.theme;
const childKey='names.v06.children.'+activeTheme;
let role='adult',childDB={},kid=null,kName='',kUnit=0,kHint='',kPending='',clip=null;
try{if(!new URLSearchParams(location.search).has('shot'))childDB=JSON.parse(localStorage.getItem(childKey)||'{}')}catch{}
function newKid(){return {done:[],games:[[false,false],[false,false]],gifts:[],thanks:'',kindness:false,pencils:[],n:0};}
function persistKid(){if(!kid||query.has('shot'))return;childDB['p:'+kName]=kid;try{localStorage.setItem(childKey,JSON.stringify(childDB))}catch{}}
function stopClip(){if(clip){clip.pause();clip=null;}}
function cue(id){stopClip();clip=new Audio('assets/'+id+'.mp3');clip.play().catch(()=>{});}
function goChild(v){stopClip();screen=v;kHint='';kPending='';render();}
function displayName(n){return DATA.lessons[n].title;}
const childDescriptions=['Аллах даёт нам еду, воздух и солнышко. Он заботится о людях и даже о маленьких муравьях.','Ар-Рахим — Милосердный. В Коране говорится о милости Аллаха к верующим.'];
const childTitles=[['Найди пять благ','Спасибо, Ар-Рахман!'],['Узнай имя на слух','Помоги Юсуфу']];
const symbols={apple:'🍎',rain:'💧',hug:'🫶',cat:'🐈',bed:'🛏️',mother:'🤲',toy:'🧸',food:'🍞',sun:'☀️'};
function bars(mask){return '<span class="segments" aria-hidden="true">'+mask.map(v=>'<i class="'+(v?'filled':'')+'"></i>').join('')+'</span>';}
function nextDock(action,mask,ready,hint){
 return '<div class="rev-next">'+b(action,'<span>Далее '+ic('arrow')+'</span>'+bars(mask),'btn sect-btn',ready?'':'disabled')+'<small aria-live="polite">'+esc(hint)+'</small></div>';
}
function layout(body,dock='',option={}){
 const isChild=role==='kid',childScreen=screen.startsWith('kid')&&screen!=='kidProfile';
 app.dataset.screen=screen;app.dataset.role=role;
 const left=screen==='welcome'?'<span class="mark">'+glassIcon('arch')+'</span>':b(option.back||'choose-mode',ic('back'),'mark','aria-label="Назад"');
 const right=screen==='welcome'?'':isChild?b('choose-mode','Режимы','mini'):b('profileMenu',ic('person'),'action','aria-label="Профиль"');
 app.innerHTML='<header class="top">'+left+'<span class="brand">'+(childScreen?'Моя книга имён':'Книга имён')+'</span>'+right+'</header><main class="main">'+body+'</main>'+(dock?'<div class="dock">'+dock+'</div>':'')+(option.nav?nav():'')+(message&&!isChild?'<div class="toast" role="status">'+esc(message)+'</div>':'');
}
function titlePlate(n,isChild){
 const l=lessons[n],src=activeTheme==='grani'?'ribbon':activeTheme==='house'?'room':'folio';
 return '<div class="rev-plate '+(isChild?'childplate':'')+'"><img src="assets/'+(isChild?'kid-map':src)+'.jpg" alt=""><div class="plate-copy"><span class="plate-ar" lang="ar" dir="rtl">'+l.arabic+'</span><h1>'+l.title+'</h1></div>'+
 (isChild?'':b('favorite',ic('star'),'rev-star'+(s.stars.includes(n)?' saved':''),'aria-pressed="'+s.stars.includes(n)+'" aria-label="Избранное имя"'))+'</div>';
}
const nameTranslations={
 'ar-rahman':'Милостивый',
 'ar-rahim':'Милосердный'
};
function adultCard(){
 const lesson=ln(), read=s.read[s.n], listened=s.audioOK[s.n], total=sections.length;
 const translation=nameTranslations[lesson.lessonId];
 const explanation=lesson.adult.definition;
 const opening=lesson.title+' — '+translation+'. ';
 const shortMeaning=explanation.startsWith(opening)?explanation.slice(opening.length):explanation;
 const mask=sections.map(id=>listened||read.includes(id));
 const completion=mask.filter(Boolean).length;
 const countLabel=listened?'Зачёт по аудио. Урок прослушан целиком':read.length+' из '+total+' разделов прочитано';
 const favorite=b('favorite',ic('star'),'rev-star'+(s.stars.includes(s.n)?' saved':''),'aria-pressed="'+s.stars.includes(s.n)+'" aria-label="Избранное имя"');
 const sound=b('sayname',ic('sound'),'plate-sound','aria-label="Послушать произношение имени"');
 const plate='<div class="rev-plate adult-name-plate"><img src="assets/folio.jpg" alt="">'+
   '<div class="plate-copy"><span class="plate-ar" lang="ar" dir="rtl">'+lesson.arabic+'</span><h1>'+esc(lesson.title)+'</h1><p class="name-translation">'+esc(translation)+'</p></div>'+
   favorite+sound+'</div>';
 const progress='<div class="adult-progress steps-heading">'+ring(completion,total,countLabel)+
   '<div><h2>Разделы имени</h2><p>'+(listened?'Аудиоурок прослушан':'Чтение или полная аудиозапись')+'</p></div></div>';
 const descriptions=['Смысл имени','Разбор слова','Действие дня','Полная запись'];
 const rows=[...sections,'audio'].map((id,i)=>{
  const checked=id==='audio'?listened:read.includes(id);
  const title=id==='audio'?'Аудиоурок':labels[i];
  return b(id,'<span class="section-icon si'+i+'">'+ic(icons[i])+'</span>'+
    '<span class="part-label"><strong>'+title+'</strong><small>'+descriptions[i]+'</small></span>'+
    '<span class="part-state"'+(checked?' role="img" aria-label="'+(id==='audio'?'Прослушано':'Прочитано')+'"':'')+'>'+ic(checked?'check':'arrow')+'</span>','adult-part');
 }).join('');
 const hint=listened?'Аудиоурок прослушан целиком':ready()?'Все три раздела прочитаны':'Прочитайте три раздела или прослушайте весь урок';
 const body=rule('Карта имён · '+(s.n+1)+' из 99')+plate+'<p class="shortmeaning">'+esc(shortMeaning)+'</p>'+
   b('saydef',ic('sound')+' Слушать значение','meaning-audio')+progress+
   '<div class="adult-sections">'+rows+'</div>';
 layout(body,nextDock('finish',mask,ready()||s.done.includes(s.n),hint),{back:'map',nav:true});
}
function childHeader(){return rule(esc(kName)+' · Детский режим');}
function childMap(){
 const artwork='<div class="trail"><img src="assets/kid-map.jpg" alt="Игровая карта первых двух имён">'+[0,1].map((n)=>b('ku-'+n,(kid.done.includes(n)?ic('check'):n===1&&!kid.done.includes(0)?ic('lock'):'')+' '+(n+1),'stop stop'+n,'aria-label="'+displayName(n)+'"')).join('')+'</div>';
 let h=childHeader()+'<h1>Карта имён</h1>'+artwork+section('Твой путь',kid.done.length+' из 99')+DATA.units.map((u,n)=>b('ku-'+n,'<span class="number">'+(n+1)+'</span><span class="desc"><strong>'+esc(u.title)+'</strong><small>'+(kid.done.includes(n)?'Изучено':n===0||n===1&&kid.done.includes(0)?'Можно играть':'Закрыто')+'</small></span>'+ic(n===0||n===1&&kid.done.includes(0)?'arrow':'lock'),'row childrow')).join('');
 layout(h+(kHint?'<div class="toast" role="status">'+esc(kHint)+'</div>':''));
}
function childCard(){
 const flags=kid.games[kUnit];
 const h=childHeader()+titlePlate(kUnit,true)+'<p class="shortmeaning">'+esc(childDescriptions[kUnit])+'</p>'+b('kidsound',ic('sound')+' Послушать','listen-kid')+section('Две игры',flags.filter(Boolean).length+' из 2')+'<div class="kidgames">'+childTitles[kUnit].map((t,i)=>b('kg-'+i,'<span class="badge">'+glassIcon(kUnit===0?(i===0?'practice':'root'):(i===0?'audio':'practice'))+'</span><span><small>Игра '+(i+1)+'</small><strong>'+esc(t)+'</strong></span><span class="tick '+(flags[i]?'done':'')+'">'+(flags[i]?ic('check'):'')+'</span>','gamerow','aria-label="'+esc(t)+(flags[i]?', пройдена':'')+'"')).join('')+'</div>';
 layout(h,nextDock('kid-next',flags,flags.every(Boolean),flags.every(Boolean)?'Обе игры пройдены':'Для перехода пройди обе игры'),{back:'kidMap'});
}
function pickTile(action,title,art,selected){
 return b(action,'<span class="object-icon" aria-hidden="true">'+art+'</span><strong>'+esc(title)+'</strong>'+(selected?'<i>'+ic('check')+'</i>':''),'toy'+(selected?' picked':''),'aria-pressed="'+selected+'"');
}
function closeGame(i){kid.games[kUnit][i]=true;persistKid();goChild('kidCard');}
function gameView(i){
 const d=CHILDREN[kUnit],t=childTitles[kUnit][i];
 let h=rule('Игра '+(i+1)+' из 2 · '+displayName(kUnit))+'<h1>'+t+'</h1>',dock='';
 if(kUnit===0&&i===0){
  h+=note('Коснись каждой картинки и послушай, о каком благе она напоминает.')+section('Твои находки',kid.gifts.length+' / 5')+'<div class="objects">'+d.gifts.map(g=>pickTile('gift-'+g.id,g.label,symbols[g.id],kid.gifts.includes(g.id))).join('')+'</div>';
  dock=b('claim-0','К карточке имени '+ic('check'),'btn',kid.gifts.length===5?'':'disabled');
 }else if(kUnit===0){
  h+=note('За что тебе хочется поблагодарить сегодня? Выбери картинку.')+'<div class="objects">'+d.thanks.map(g=>pickTile('thanks-'+g.id,g.label,symbols[g.id],kid.thanks===g.id)).join('')+'</div>';dock=b('claim-1','Готово '+ic('check'),'btn',kid.thanks?'':'disabled');
 }else if(i===0){
  const q=d.questions[0];h+=note(q.prompt)+b('namecue',ic('sound')+' Послушать имя','secondary')+'<div class="answerbox">'+q.options.map(o=>b('recognize-'+o.id,esc(o.label),'choice')).join('')+'</div>';if(kPending==='correct')dock=b('claim-0','К карточке имени '+ic('check'));
 }else{
  const q=d.questions[1];h+=note(d.story)+section(q.title);
  if(!kid.kindness)h+=q.options.map(o=>b('kind-'+o.id,esc(o.label),'choice')).join('');
  else{h+=note('Собери три карандаша в коробку.')+'<div class="objects pencils">'+['Красный','Синий','Жёлтый'].map((n,j)=>pickTile('pencil-'+j,n,['🟥','🟦','🟨'][j]+' ✎',kid.pencils.includes(j))).join('')+'</div>'+section('В коробке',kid.pencils.length+' / 3');dock=b('claim-1','Готово '+ic('check'),'btn',kid.pencils.length===3?'':'disabled');}
 }
 if(kHint)h+='<p class="gamehint" role="status">'+esc(kHint)+'</p>';layout(h,dock,{back:'kidCard'});
}
function drawRevision(){
 if(screen==='welcome'){
  const scene=activeTheme==='house'?'house':activeTheme==='grani'?'glass':'folio';
  layout(heading('99 имён Аллаха','Книга имён')+pic('welcomePic',scene)+'<blockquote class="hadith"><p>«У Аллаха — девяносто девять имён, сто без одного. Кто постигнет их — войдёт в Рай».</p><small>Аль-Бухари, 6410 · фрагмент в редакции проекта</small></blockquote>',b('enter-kid','Детский режим '+ic('arrow'),'secondary')+b('enter-adult','Взрослый режим '+ic('arrow')));return true;
 }
 if(screen==='profile'||screen==='kidProfile'){
  const child=screen==='kidProfile',user=child?kName:s.name;
  layout(heading(child?'Детский режим':'Взрослый режим',child?'Как тебя зовут?':'Как к вам обращаться?')+pic('smhero',child?'kid-map':activeTheme==='house'?'house':activeTheme==='grani'?'glass':'folio')+'<label class="inline" for="username">'+(child?'Твоё имя':'Имя или псевдоним')+'</label><input id="username" class="nm" maxlength="40" autocomplete="given-name" placeholder="Введите имя" value="'+esc(user)+'">'+(kHint?note(esc(kHint)):''),
   b('confirm-name','Далее '+ic('arrow')));return true;
 }
 if(screen==='card'){adultCard();return true}
 if(screen==='kidMap'){childMap();return true}if(screen==='kidCard'){childCard();return true}
 if(screen==='kidFirst'||screen==='kidSecond'){gameView(screen==='kidFirst'?0:1);return true}
 if(screen==='kidEnd'){layout(childHeader()+heading('Книга имён','Два имени изучены')+pic('mapPic','kid-map')+section('Твоя коллекция')+kid.done.map(n=>row('ku-'+n,displayName(n),'Обе игры пройдены','check')).join(''),b('kidMap','На карту'),{back:'kidMap'});return true}
 return false;
}
function revisionAction(k){
 if(k==='choose-mode'){stopClip();role='adult';kHint='';go('welcome');return true}
 if(k==='enter-kid'||k==='enter-adult'){role=k==='enter-kid'?'kid':'adult';kHint='';message='';go(role==='kid'?'kidProfile':'profile');return true}
 if(k==='confirm-name'){
  const input=document.getElementById('username'),name=input.value.trim();
  if(!name){kHint='Введите имя или псевдоним.';render();document.getElementById('username').focus();return true;}
  if(role==='kid'){kName=name;kid=childDB['p:'+kName]||newKid();kUnit=kid.n;persistKid();goChild('kidMap');}
  else{if(s.name&&s.name!==name){try{localStorage.setItem(key+'.person.'+s.name,JSON.stringify(s));s=Object.assign(empty(),JSON.parse(localStorage.getItem(key+'.person.'+name)||'{}'));}catch{s=empty()}}s.name=name;go('map');}
  return true;
 }
 if(k==='markRead'){if(!sections.includes(screen))return true;if(!s.read[s.n].includes(screen))s.read[s.n].push(screen);go('card');return true}
 if(k==='finish'){if(!ready()&&!s.done.includes(s.n))return true;if(!s.done.includes(s.n))s.done.push(s.n);if(typeof writeHistory==='function')writeHistory();if(s.n===0){stash();s.n=1;if(!s.began.includes(1))s.began.push(1);go('card')}else go('finish');return true}
 if(k==='kidMap'||k==='kidCard'){goChild(k);return true}
 if(k.startsWith('ku-')){const n=Number(k.slice(3));if(n===0||n===1&&kid.done.includes(0)){kUnit=kid.n=n;persistKid();goChild('kidCard')}else{kHint=n===1?'Сначала пройди обе игры имени Ар-Рахман.':'Это имя откроется в следующих уроках.';render();}return true}
 if(k==='kg-0'||k==='kg-1'){goChild(k==='kg-0'?'kidFirst':'kidSecond');return true}
 if(k==='kidsound'||k==='namecue'){cue(k==='namecue'?'rahim-name':kUnit?'rahim-intro':'intro');return true}
 if(k.startsWith('gift-')){const id=k.slice(5),g=CHILDREN[0].gifts.find(x=>x.id===id);if(!g)return true;if(!kid.gifts.includes(id))kid.gifts.push(id);cue(g.audio);persistKid();render();return true}
 if(k.startsWith('thanks-')){kid.thanks=k.slice(7);persistKid();render();return true}
 if(k.startsWith('recognize-')){const q=CHILDREN[1].questions[0],ok=k.slice(10)===q.answer;kPending=ok?'correct':'';kHint=ok?q.feedback:q.hint;render();return true}
 if(k.startsWith('kind-')){const q=CHILDREN[1].questions[1],ok=k.slice(5)===q.answer;kid.kindness=ok;kHint=ok?q.feedback:q.hint;persistKid();render();return true}
 if(k.startsWith('pencil-')&&kid.kindness){const i=Number(k.slice(7));if([0,1,2].includes(i)&&!kid.pencils.includes(i))kid.pencils.push(i);persistKid();render();return true}
 if(k==='claim-0'||k==='claim-1'){const i=k==='claim-0'?0:1,ok=kUnit===0?(i===0?kid.gifts.length===5:!!kid.thanks):(i===0?kPending==='correct':kid.kindness&&kid.pencils.length===3);if(ok)closeGame(i);return true}
 if(k==='kid-next'){if(!kid.games[kUnit].every(Boolean))return true;if(!kid.done.includes(kUnit))kid.done.push(kUnit);if(kUnit===0){kid.n=kUnit=1;persistKid();goChild('kidCard')}else{persistKid();goChild('kidEnd')}return true}
 return false;
}
function revPreview(id){
 role='adult';kHint='';message='';
 if(['adult0','adult1','adult2','adult3','audioComplete'].includes(id)){s.n=0;s.began=[0];s.read[0]=id==='audioComplete'?[]:sections.slice(0,Number(id.slice(-1)));s.audioOK[0]=id==='audioComplete';screen='card';return}
 if(!id.startsWith('kc'))return;
 role='kid';kid=newKid();kName='Алия';kUnit=0;kPending='';const map={kcProfile:'kidProfile',kcMap:'kidMap',kcCard:'kidCard',kcFirst:'kidFirst',kcSecond:'kidSecond',kcOne:'kidCard',kcTwo:'kidCard',kcNext:'kidCard',kcHear:'kidFirst',kcHelp:'kidSecond',kcEnd:'kidEnd'};screen=map[id];if(id==='kcProfile')kName='';
 if(['kcOne','kcSecond','kcTwo','kcNext','kcHear','kcHelp','kcEnd'].includes(id)){kid.games[0][0]=true;kid.gifts=CHILDREN[0].gifts.map(x=>x.id)}
 if(['kcTwo','kcNext','kcHear','kcHelp','kcEnd'].includes(id)){kid.games[0][1]=true;kid.thanks='sun';}
 if(['kcNext','kcHear','kcHelp','kcEnd'].includes(id)){kUnit=kid.n=1;kid.done=[0]}
 if(id==='kcHelp'){kid.kindness=true;kid.pencils=[0]}
 if(id==='kcEnd'){kid.games[1]=[true,true];kid.done.push(1)}
}
