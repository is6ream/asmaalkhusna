const prefKey='zungara.garden.preferences.1';
let prefs={size:'normal',speed:1};
try{const p=JSON.parse(localStorage.getItem(prefKey)||'{}');if(p.size==='large')prefs.size='large';if([0.85,1,1.15].includes(p.speed))prefs.speed=p.speed}catch{}
let shortPlayer=null,shortButton='';
function stopShort(){if(shortPlayer){shortPlayer.onended=null;shortPlayer.onerror=null;shortPlayer.pause();shortPlayer=null;}shortButton='';syncShort();}
function syncShort(){for(const key of ['saydef','sayname']){const el=app.querySelector('[data-a="'+key+'"]');if(!el)continue;const playing=shortButton===key;el.setAttribute('aria-pressed',String(playing));el.setAttribute('aria-label',(playing?'Остановить озвучку':key==='saydef'?'Послушать определение':'Послушать имя'));const icon=el.querySelector('.sound-state');if(icon)icon.innerHTML=ic(playing?'pause':'sound');}}
function speak(name){
 const action=name?'sayname':'saydef';
 if(shortButton===action){stopShort();return}
 stopShort();const audio=new Audio('assets/'+(name?(s.n?'rahim-name.mp3':'rahman-name.wav'):(s.n?'rahim-short.wav':'rahman-short.wav')));
 shortPlayer=audio;shortButton=action;audio.playbackRate=prefs.speed;syncShort();
 audio.onended=()=>{if(shortPlayer===audio)stopShort()};
 const failed=()=>{if(shortPlayer!==audio)return;stopShort();message='Запись не удалось воспроизвести. Нажмите ещё раз.';render();};audio.onerror=failed;audio.play().catch(failed);
}
function gardenGlyphs(){
 Object.assign(paths,{
  cog:'M9.5 3h5l.7 2.5 1.5.9 2.5-.7 2.4 4.1-1.9 1.9v1.1l1.9 1.9-2.4 4.1-2.5-.7-1.5.9-.7 2.5h-5l-.7-2.5-1.5-.9-2.5.7-2.4-4.1 1.9-1.9v-1.1l-1.9-1.9 2.4-4.1 2.5.7 1.5-.9z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  treeRoots:'M12 20v-7m0 7-3 2m3-2 3 2m-3-7-3-2m3 2 3-3 M6 14a3.3 3.3 0 0 1-1.1-6.3 3.5 3.5 0 0 1 4.8-3.8 3.4 3.4 0 0 1 6.2.4 3.2 3.2 0 0 1 3.7 4.2A3 3 0 0 1 18 14z',
  clipboard:'M9 4H6a1 1 0 0 0-1 1v15h14V5a1 1 0 0 0-1-1h-3 M9 2h6v4H9z M8 11l1 1 2-3m2 2h3 M8 16l1 1 2-3m2 2h3',
  pause:'M8 5v14 M16 5v14', double:'m6 6 6 6-6 6m6-12 6 6-6 6'
 });
}
function cardToolbar(){return '<header class="g-head">'+b('home',ic('home'),'g-round','aria-label="Домой" title="Домой"')+'<div class="g-brand"><strong>Книга имён</strong><small>Взрослый режим</small></div>'+b('settings',ic('cog'),'g-round','aria-label="Настройки" title="Настройки"')+'</header>';}
function prayerTitle(l){
 const starred=s.stars.includes(s.n);
 return '<section class="g-title"><div class="g-order">Имя '+String(s.n+1).padStart(2,'0')+' из 99</div>'+b('sayname','<span class="g-ar" dir="rtl" lang="ar">'+l.arabic+'</span><span class="g-rule" aria-hidden="true">◆</span><span class="g-name">'+l.title+'</span>','g-pronounce','aria-label="Послушать имя" aria-pressed="false"')+b('favorite',ic('star'),'g-fav'+(starred?' saved':''),'aria-label="Имя в избранном" aria-pressed="'+starred+'" title="Избранное"')+'</section>';
}
function gardenCard(){
 gardenGlyphs();app.dataset.screen='card';app.dataset.size=prefs.size;
 const l=ln(),read=s.read[s.n],canFinish=ready()||s.done.includes(s.n);
 const modules=[['lesson','Урок','book'],['root','Корень','treeRoots'],['practice','Практика','clipboard'],['audio','Аудио','audio']];
 const menu=modules.map(([id,label,icon])=>{
  const done=id==='audio'?s.audioOK[s.n]:read.includes(id);
  return b(id,ic(icon)+'<span>'+label+'</span>'+(done?'<i aria-label="Пройдено">'+ic('check')+'</i>':''),'g-module');
 }).join('');
 const info=s.done.includes(s.n)?'Имя изучено':s.audioOK[s.n]?'Аудиоурок прослушан целиком':ready()?'Прочитаны все три раздела':read.length+' из 3 разделов прочитано';
 const desc=canFinish?info:(read.length?'Прочитано '+read.length+' из 3 · можно прослушать весь урок':'Прочитайте три раздела или прослушайте весь урок');
 app.innerHTML='<main class="g-scroll"><div class="g-page">'+cardToolbar()+'<div class="g-scene">'+prayerTitle(l)+'</div><div class="g-controls"><section class="g-def">'+b('saydef','<span class="sound-state">'+ic('sound')+'</span>','g-round g-listen','aria-label="Послушать определение" aria-pressed="false"')+'<p>'+esc(l.adult.definition)+'</p></section><div class="g-grid">'+menu+'</div><div class="g-end">'+b('finish','Далее '+ic('double'),'g-next',canFinish?'':'disabled aria-describedby="g-progress"')+'<small id="g-progress">'+desc+'</small></div></div></div></main>'+
 (message?'<div class="toast" role="status">'+esc(message)+'</div>':'');
 syncShort();
}
function openGardenSettings(){
 stopShort();if(document.getElementById('g-settings'))return;
 const dialog=document.createElement('dialog');dialog.id='g-settings';dialog.setAttribute('aria-labelledby','g-setting-name');
 const field=(title,name,choices,active)=>'<fieldset><legend>'+title+'</legend><div class="g-options">'+choices.map(([value,label])=>'<label><input type="radio" name="'+name+'" value="'+value+'" '+(String(active)===String(value)?'checked':'')+'><span>'+label+'</span></label>').join('')+'</div></fieldset>';
 dialog.innerHTML='<div class="g-dialog-head"><h2 id="g-setting-name">Настройки</h2><button type="button" class="g-close" aria-label="Закрыть">×</button></div>'+
 field('Размер текста','textSize',[['normal','Обычный'],['large','Крупный']],prefs.size)+field('Скорость озвучки','speed',[[0.85,'0,85×'],[1,'1×'],[1.15,'1,15×']],prefs.speed)+'<button class="g-confirm" type="button">Готово</button>';
 app.append(dialog);dialog.addEventListener('change',e=>{const r=e.target;if(r.name==='textSize')prefs.size=r.value;else if(r.name==='speed')prefs.speed=Number(r.value);app.dataset.size=prefs.size;try{localStorage.setItem(prefKey,JSON.stringify(prefs))}catch{}});
 for(const el of dialog.querySelectorAll('button'))el.onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{dialog.remove();app.querySelector('[data-a="settings"]')?.focus({preventScroll:true});},{once:true});dialog.showModal();
}
