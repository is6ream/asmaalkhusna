function emblem(){return '<span class="emblem" aria-hidden="true"><i></i></span>'}
function headRule(text){return '<div class="folio-rule"><span>'+text+'</span><i></i></div>'}
function entryCover(n,welcome=false){
 const l=lessons[n],resume=s.began.includes(n)&&s.n===n;
 return '<div class="entry-cover'+(welcome?' cover-welcome':'')+'"><img alt="" src="assets/folio.jpg"><div class="cover-inner">'+
 (welcome?rule('99 имён Аллаха')+'<h1>Книга<br>имён</h1>':rule('Текущее имя  ·  '+String(n+1).padStart(2,'0')+' / 99')+'<h2>'+l.title+'</h2><div class="cover-ar" dir="rtl" lang="ar">'+l.arabic+'</div>'+b(resume?'resume':'unit-'+n,(resume?'Продолжить':'Открыть урок')+' '+ic('arrow'),'goldsmall'))+
 '</div></div>';
}
function shelfLink(action,title,sub,img){
 return b(action,'<img alt="" src="assets/'+img+'.jpg"><span class="shelf-copy"><strong>'+title+'</strong><small>'+sub+'</small></span><span class="circ">'+ic('arrow')+'</span>','shelf shelf-'+img);
}
function homePage(){
 const n=s.n===0&&s.done.includes(0)&&!s.done.includes(1)?1:s.n;
 return heading('Имена Аллаха','Моя библиотека')+entryCover(n)+
 '<div class="shelves">'+shelfLink('calendar','Повторение','Календарь занятий','beads')+shelfLink('notes','Цитатник',s.notes.length?'Сохранено отрывков · '+s.notes.length:'Сохранённые отрывки','notebook')+'</div>'+
 b('map','<span>'+ic('map')+' <strong>Карта имён</strong></span><small>'+s.done.length+' из 99 изучено</small>'+ic('arrow'),'catalogue-link');
}
function mapPage(){
 return heading('Моя библиотека','Карта имён')+'<div class="map-summary"><div><strong>'+s.done.length+'</strong><span> / 99 изучено</span></div>'+prog(s.done.length,99)+'</div>'+
 headRule('Имена по порядку')+'<div class="namesList">'+DATA.units.map(nameRow).join('')+'</div>';
}
function namePlate(n,withSound=true){
 return '<div class="nameplate"><img src="assets/arch.jpg" alt=""><div class="plate-copy"><span class="arabic" dir="rtl" lang="ar">'+lessons[n].arabic+'</span><strong>'+(n?'Милосердный':'Милостивый')+'</strong></div>'+
 (withSound?b('sayname',ic('sound'),'plate-sound','aria-label="Послушать имя"'):'')+'</div>';
}
function cardPage(){
 const l=ln(),read=s.read[s.n];
 const tiles=[['lesson','Урок','Смысл имени','book'],['root','Корень','Разбор слова','root'],['practice','Практика','Действие дня','sun'],['audio','Аудио','Полный урок','audio']];
 return rule('Карта имён  /  '+String(s.n+1).padStart(2,'0')+' из 99')+'<div class="lessonHead"><h1>'+l.title+'</h1>'+
 b('favorite',ic('star'),'action '+(s.stars.includes(s.n)?'selected':''),'aria-label="Избранное" aria-pressed="'+s.stars.includes(s.n)+'"')+'</div>'+namePlate(s.n)+
 '<div class="meaning"><p>'+esc(l.adult.definition)+'</p>'+b('saydef',ic('sound')+' Слушать значение','listen')+'</div>'+section('Изучение',read.length+' / 3 прочитано')+
 '<div class="parts">'+tiles.map(([k,t,sub,icon])=>b(k,'<span class="part-icon">'+ic(icon)+'</span><span><strong>'+t+'</strong><small>'+sub+'</small></span>'+
 (read.includes(k)||k==='audio'&&s.audioOK[s.n]?'<i>'+ic('check')+'</i>':''),'part')).join('')+'</div>';
}
function notebookPage(){
 const saved=s.notes;
 let h=heading('Моя библиотека','Цитатник')+ '<div class="journal-cover"><img src="assets/notebook.jpg" alt=""><strong>Мои отрывки</strong><small>Сохранено · '+saved.length+'</small></div>';
 if(!saved.length)return h+'<div class="leaf empty-leaf"><h2>Первый отрывок</h2><p>Откройте урок и нажмите «В цитатник» под выделенным абзацем.</p>'+b('unit-'+s.n,'Перейти к имени '+ic('arrow'),'paper-link')+'</div>';
 return h+saved.map(n=>{const l=lessons[n],q=l.adult.quotes[0];return '<article class="leaf"><div class="leaflabel">'+ic('notes')+'<span>Имя '+String(n+1).padStart(2,'0')+' / 99</span></div><h2>'+l.title+'</h2><p>'+esc(q.text)+'</p><div class="leafsrc">'+esc(src(n))+'</div>'+b('anchor-'+n,'Открыть в уроке '+ic('arrow'),'paper-link')+'</article>'}).join('');
}
