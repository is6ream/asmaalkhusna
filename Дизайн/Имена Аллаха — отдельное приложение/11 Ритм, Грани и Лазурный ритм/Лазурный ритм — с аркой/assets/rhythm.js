function dayKey(date){
 const pad=n=>String(n).padStart(2,'0');
 return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
}
const dateFrom=k=>new Date(k+'T12:00:00');
function offsetDay(k,n){const d=dateFrom(k);d.setDate(d.getDate()+n);return dayKey(d);}
function dayLabel(k,opts){return dateFrom(k).toLocaleDateString('ru-RU',opts);}
const pretty=k=>dayLabel(k,{day:'numeric',month:'long'});
let selectedDay=dayKey(new Date()), calendarTab='grid', chooseName=false, reviewing=null;
function ring(n,total,caption){
 const ratio=Math.max(0,Math.min(100,Math.round(100*n/total)));
 return '<div class="ring" role="img" style="--pct:'+ratio+'%" aria-label="'+esc(caption)+'"><span>'+n+'<i>/'+total+'</i></span></div>';
}
function heroCard(n=s.n,welcome=false){
 const name=lessons[n],label=welcome?'99 ИМЁН АЛЛАХА':'ИМЯ '+String(n+1).padStart(2,'0')+' / 99';
 return '<div class="rh-cover '+(welcome?'w-cover':'')+'"><img src="assets/folio.jpg" alt=""><div class="cover-copy">'+rule(label)+(welcome?'<h1>Книга<br>имён</h1>':'<h2>'+name.title+'</h2><div class="hero-ar" lang="ar" dir="rtl">'+name.arabic+'</div>'+b(s.began.includes(n)&&s.n===n?'resume':'unit-'+n,(s.began.includes(n)?'Продолжить':'Открыть урок')+ic('arrow'),'cover-cta'))+'</div></div>';
}
function quickTiles(){
 return '<div class="quick">'+[['calendar','Мой календарь','calendar'],['notes','Цитатник','quotes']].map(([k,label,art])=>b(k,'<img src="assets/'+art+'.jpg" alt=""><span>'+label+'</span><i>'+ic('arrow')+'</i>','quicktile '+art)).join('')+'</div>';
}
const stepsCount=n=>s.read[n].length;
const npct=n=>s.done.includes(n)||s.audioOK[n]?100:Math.round(stepsCount(n)*100/3);
function nameModule(u,i){
 const open=unlocked(i),done=s.done.includes(i),current=s.began.includes(i),pct=i<=1?npct(i):0;
 const status=done?'Изучено':current?'В процессе':open?'Доступно':'Закрыто';
 const sub=i===0?'Милостивый':i===1?'Милосердный':'';
 return b('unit-'+i,'<span class="modno">'+String(i+1).padStart(2,'0')+'</span><span class="module-copy"><strong>'+esc(u.title)+'</strong><small>'+[sub,status].filter(Boolean).join(' · ')+'</small>'+(open?'<span class="modline"><i style="width:'+pct+'%"></i></span>':'')+'</span><span class="modend">'+(done?ic('check'):open?(pct||0)+'%':ic('lock'))+'</span>','module m'+(i%3)+(open?'':' quiet'));
}
function homePage(){
 let n= s.done.includes(s.n)&&s.n===0&&!s.done.includes(1)?1:s.n;
 return heading('Личный маршрут','Мои занятия')+heroCard(n)+quickTiles()+section('Имена в работе',s.done.length+' из 99 изучено')+DATA.units.slice(0,2).map(nameModule).join('')+b('map','Все 99 имён '+ic('arrow'),'textlink');
}
function mapPage(){
 return heading('Книга имён','Карта имён')+'<div class="summary">'+ring(s.done.length,99,'Изученные имена')+'<div><strong>Ваш путь</strong><p>Изучайте имена по порядку.<br>К пройденным можно вернуться.</p></div></div>'+section('Имена по порядку','99')+'<div class="modules">'+DATA.units.map(nameModule).join('')+'</div>';
}
function cardPage(){
 const l=ln(),n=s.n;
 let parts=[['lesson','Урок','Смысл имени','book'],['root','Корень','Разбор слова','root'],['practice','Практика','Действие дня','sun'],['audio','Аудиоурок','Запись целиком','audio']];
 return rule('Карта имён  /  '+String(n+1).padStart(2,'0')+' из 99')+'<div class="lessonHead"><h1>'+l.title+'</h1>'+b('favorite',ic('star'),'action '+(s.stars.includes(n)?'selected':''),'aria-label="Избранное" aria-pressed="'+s.stars.includes(n)+'"')+'</div>'+
 '<div class="nameband"><div class="arabic" lang="ar" dir="rtl">'+l.arabic+'</div><strong>'+(n?'Милосердный':'Милостивый')+'</strong>'+b('sayname',ic('sound'),'band-sound','aria-label="Послушать имя"')+'</div><p class="definition">'+esc(l.adult.definition)+'</p>'+b('saydef',ic('sound')+' Слушать значение','listen')+
 '<div class="steps-heading">'+ring(stepsCount(n),3,'Прочитано разделов')+'<div><h2>Разделы имени</h2><small>'+(s.audioOK[n]?'Аудиоурок прослушан':'Чтение или полная аудиозапись')+'</small></div></div><div class="lesson-rows">'+parts.map(([k,t,d,ico],i)=>b(k,'<span class="section-icon si'+i+'">'+ic(ico)+'</span><strong>'+t+'</strong><small>'+d+'</small>'+ic(s.read[n].includes(k)||k==='audio'&&s.audioOK[n]?'check':'arrow'),'lesson-row')).join('')+'</div>';
}
function calendarEvents(){return [...s.history.map(x=>({...x,kind:'studied'})),...s.plan.map(x=>({...x,kind:x.checked?'reviewed':'review'}))].sort((a,b)=>a.date.localeCompare(b.date)||a.n-b.n);}
const eventName={studied:'Имя изучено',review:'Повторение',reviewed:'Повторено'};
function eventRow(e,withDate=false){
 return row((e.kind==='review'?'review-':'unit-')+e.n,lessons[e.n].title,(withDate?pretty(e.date)+' · ':'')+eventName[e.kind],e.kind==='review'?'book':'check');
}
function calendarPage(){
 const events=calendarEvents(),month=selectedDay.slice(0,7),d=dateFrom(selectedDay),today=dayKey(new Date());
 let h=heading('Личный маршрут','Мой календарь')+'<div class="seg" aria-label="Вид расписания">'+b('cal-grid','Календарь',calendarTab==='grid'?'on':'','aria-pressed="'+(calendarTab==='grid')+'"')+b('cal-list','Список',calendarTab==='list'?'on':'','aria-pressed="'+(calendarTab==='list')+'"')+'</div>';
 const title=d.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}).replace(/\s?г\.$/,'');
 h+='<div class="calendar"><div class="month-head"><strong>'+title+'</strong>'+b('month-prev',ic('back'),'round','aria-label="Предыдущий месяц"')+b('month-next',ic('arrow'),'round','aria-label="Следующий месяц"')+'</div>';
 if(calendarTab==='grid'){
  const start=new Date(d.getFullYear(),d.getMonth(),1,12),last=new Date(d.getFullYear(),d.getMonth()+1,0,12).getDate(),skip=(start.getDay()+6)%7;
  h+='<div class="days">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(v=>'<small>'+v+'</small>').join('')+'<span></span>'.repeat(skip);
  for(let i=1;i<=last;i++){const k=month+'-'+String(i).padStart(2,'0'),has=events.some(e=>e.date===k);h+=b('date-'+k,'<span>'+i+'</span>'+(has?'<i></i>':''),(k===selectedDay?'chosen ':'')+(k===today?'today':''),'aria-label="'+esc(pretty(k)+(has?', есть занятие':''))+'" aria-pressed="'+(k===selectedDay)+'"');}
  h+='</div></div>'+section(pretty(selectedDay),'Занятия дня');const items=events.filter(e=>e.date===selectedDay);
  h+=items.length?items.map(e=>eventRow(e)).join(''):'<div class="paper smallpaper">Занятий на этот день пока нет.</div>';
 }else{
  h+='</div>';const items=events.filter(e=>e.date.startsWith(month));h+=items.length?items.map(e=>'<div class="agenda">'+eventRow(e,true).replace('data-a="review-'+e.n+'"','data-a="fromlist-'+e.date+'-'+e.n+'"')+'</div>').join(''):'<div class="paper">Занятий на этот месяц пока нет.</div>';
 }
 if(calendarTab==='grid'&&selectedDay>=today&&s.done.length)h+='<div class="buttons">'+b('choose-plan',chooseName?'Закрыть выбор':'Назначить себе повторение','secondary')+'</div>';
 if(chooseName&&calendarTab==='grid')h+=s.done.map(n=>row('plan-'+n,lessons[n].title,'Повторить '+pretty(selectedDay),'book')).join('');
 return h;
}
function writeHistory(){if(!s.history.some(e=>e.n===s.n))s.history.push({date:dayKey(new Date()),n:s.n});}
function calendarAction(k){
 if(k==='calendar'||k==='plan-after'){calendarTab='grid';chooseName=false;selectedDay=k==='plan-after'?offsetDay(dayKey(new Date()),1):dayKey(new Date());if(k==='plan-after')chooseName=true;go('calendar');return true;}
 if(k==='month-prev'||k==='month-next'){const d=dateFrom(selectedDay);d.setDate(1);d.setMonth(d.getMonth()+(k==='month-prev'?-1:1));selectedDay=dayKey(d);chooseName=false;go('calendar');return true;}
 if(k.startsWith('cal-')){calendarTab=k==='cal-list'?'list':'grid';chooseName=false;go('calendar');return true;}
 if(k.startsWith('date-')){selectedDay=k.slice(5);chooseName=false;go('calendar');return true;}
 if(k==='choose-plan'){chooseName=!chooseName;go('calendar');return true;}
 if(k.startsWith('plan-')){const n=Number(k.slice(5));if(!s.done.includes(n))return true;if(!s.plan.some(e=>e.date===selectedDay&&e.n===n))s.plan.push({n,date:selectedDay,checked:false});chooseName=false;save();go('calendar');return true;}
 if(k.startsWith('fromlist-')){selectedDay=k.slice(9,19);k='review-'+k.slice(20);}
 if(k.startsWith('review-')){const n=Number(k.slice(7));if(!s.plan.some(x=>x.n===n&&x.date===selectedDay&&!x.checked))return true;reviewing={n,date:selectedDay};s.n=n;quiz='';go('test');return true;}
 return false;
}
function previewCalendar(id){
 const today=dayKey(new Date());selectedDay=today;calendarTab=id==='agenda'?'list':'grid';chooseName=false;reviewing=null;
 s.history=[];s.plan=[];
 if(['calendar','agenda','home'].includes(id)){
  const d=dateFrom(today),stamp=dayKey(new Date(d.getFullYear(),d.getMonth(),Math.min(5,d.getDate()),12));
  s.history=[{date:stamp,n:0}];s.plan=[{date:today,n:0,checked:false}];s.done=[0];s.read[0]=[...sections];s.began=[0,1];s.n=1;s.read[1]=['lesson'];s.last='root';
 }
}
