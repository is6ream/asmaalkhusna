"use strict";

// Conventional alphabet order. Each pair is also an independently assignable activity.
const arabicAlphabet = [
  ["ا","алиф","Похожа на высокую прямую черту.","باب","дверь"],
  ["ب","ба","Одна точка снизу.","باب","дверь"],
  ["ت","та","Две точки сверху.","تُفَّاح","яблоки"],
  ["ث","са","Три точки сверху.","ثَعْلَب","лиса"],
  ["ج","джим","Одна точка внутри изгиба.","جَمَل","верблюд"],
  ["ح","ха (гортанная)","Изгиб как у джим, но без точки.","حَلِيب","молоко"],
  ["خ","ха (с точкой)","Над изгибом одна точка.","خُبْز","хлеб"],
  ["د","даль","Короткий уголок без точки.","دُبّ","медведь"],
  ["ذ","заль","Над уголком одна точка.","ذُرَة","кукуруза"],
  ["ر","ра","Дуга уходит вниз, точек нет.","رُمَّان","гранат"],
  ["ز","зай","Одна точка над дугой.","زَهْرَة","цветок"],
  ["س","син","Три зубчика без точек.","سَمَك","рыба"],
  ["ش","шин","Над зубчиками три точки.","شَمْس","солнце"],
  ["ص","сад","В начале буквы вытянутая петля, сверху нет точки.","صَقْر","сокол"],
  ["ض","дад","Над вытянутой петлёй одна точка.","ضِفْدَع","лягушка"],
  ["ط","та (твёрдая)","Над петлёй высокая прямая черта.","طَبْل","барабан"],
  ["ظ","за (твёрдая)","Над петлёй высокая черта и точка.","ظَرْف","конверт"],
  ["ع","айн","Верх похож на открытый изгиб без точки.","عِنَب","виноград"],
  ["غ","гайн","Над открытым изгибом одна точка.","غُرَاب","ворон"],
  ["ف","фа","Над маленькой головкой одна точка.","فِيل","слон"],
  ["ق","каф","Над головкой две точки.","قَمَر","луна"],
  ["ك","кяф","В отдельной букве есть маленький знак внутри.","كِتَاب","книга"],
  ["ل","лям","Высокая черта переходит в широкую дугу.","لَيْمُون","лимон"],
  ["م","мим","Небольшая головка и опускающийся хвост.","مَوْز","бананы"],
  ["ن","нун","Над чашечкой одна точка.","نَجْم","звезда"],
  ["ه","ха (лёгкая)","Отдельная буква похожа на маленькую петельку.","هِلَال","полумесяц"],
  ["و","вав","Маленькая головка и изогнутый хвост.","وَرْدَة","роза"],
  ["ي","йа","Под изгибом две точки.","يَد","рука"],
].map(([glyph,name,tip,word,meaning], index)=>({glyph,name,tip,word,meaning,track:"abc-"+String(index+1).padStart(2,"0")}));

const alphabetUnits = [];
const alphabetById = new Map();
const alphabetVoicePaths = Object.fromEntries(arabicAlphabet.map(l=>[l.track,"assets/family/alphabet/"+l.track+".mp3"]));
for (let i=0; i<arabicAlphabet.length; i+=2) {
  const number=i/2+1, pair=arabicAlphabet.slice(i,i+2);
  const id=i===0?"letters":"letters-"+String(number).padStart(2,"0");
  const title=pair[0].name[0].toUpperCase()+pair[0].name.slice(1)+" и "+pair[1].name;
  const steps=i===0?WORD_STEPS:[0,1,0,1].map((index,step)=>{
    const target=pair[index], matchWord=step>=2;
    const options=[...pair];
    if ((number+step+(matchWord?1:0))%3===0) options.reverse();
    return {
      question:matchWord?'Какое слово начинается с буквы «'+target.name+'»?':'Найди букву «'+target.name+'».',
      instruction:matchWord?"Рассмотри первую букву справа.":"Послушай название и выбери знак.",
      choices:options.map(l=>[l.track,matchWord?l.word:l.glyph,matchWord?l.meaning:""]),
      answer:target.track, track:target.track,
      hint:target.tip+(matchWord?' Ищи эту букву в начале слова «'+target.meaning+'».':""),
      proof:matchWord?target.word+" («"+target.meaning+"») начинается с "+target.glyph:"Буква "+target.glyph+" — "+target.name,
    };
  });
  const unit={id,number,title,pair,steps};
  alphabetUnits.push(unit);
  alphabetById.set(id,unit);
}
function alphabetProgress(p) {
  return new Set(entries(p).map(e=>e.type).filter(t=>alphabetById.has(t)));
}
function alphabetRoute(p,unit) {
  return "#course/"+p+"/letters/"+unit.id;
}
function alphabetStatus(p,unit,completed) {
  if(completed.has(unit.id))return "Пройден";
  if(read(key(p,unit.id)))return "Начат";
  return "Впереди";
}
function alphabetOutline(p,selected,completed) {
  return '<div class="alphabet-outline">'+alphabetUnits.map(unit=>
    '<a href="'+alphabetRoute(p,unit)+'" '+(unit===selected?'aria-current="page"':'')+'><span class="alphabet-pair" lang="ar" dir="rtl">'+unit.pair.map(l=>l.glyph).join(" · ")+'</span><span><b>'+unit.number+'. '+esc(unit.title)+'</b><small>'+alphabetStatus(p,unit,completed)+'</small></span></a>'
  ).join("")+'</div>';
}
function alphabetCourse(p,unitId,visual) {
  const completed=alphabetProgress(p);
  const unit=alphabetById.get(unitId)||alphabetUnits.find(u=>!completed.has(u.id))||alphabetUnits[0];
  return '<div class="catalog-intro">'+link('#catalog/'+p,'← В каталог','back')+'</div><article class="catalog-detail"><div class="detail-cover">'+visual+'</div><div class="detail-body"><p class="kicker">28 букв · 14 уроков</p><h1>Арабские буквы</h1><p>'+esc(COURSES.letters.description)+'</p></div></article>'+
    '<section class="learner-actions"><small>Урок '+unit.number+' из 14</small><h2>'+esc(unit.title)+'</h2><p>Пройдено уроков: '+completed.size+' из 14</p></section>'+learnerActions(p,unit.id)+
    '<section class="learner-actions"><h2>Все уроки</h2>'+alphabetOutline(p,unit,completed)+'</section>'+
    '<details class="learner-actions"><summary>Об аудиозаписях букв</summary><p>Названия произносит Ibraheem alex. Для Zungara запись разделена по паузам на 28 фрагментов и переведена в MP3. <a href="https://commons.wikimedia.org/wiki/File:حروف_الأبجدية_العربية_Arabic_alphabet.ogg">Исходная запись</a> · <a href="https://www.gnu.org/licenses/fdl-1.3.html">GNU FDL 1.3</a></p></details>';
}
function alphabetPanel(p) {
  const completed=alphabetProgress(p);
  return '<article class="panel"><h3>Арабские буквы</h3><p>Пройдено уроков: '+completed.size+' из 14</p><progress value="'+completed.size+'" max="14" aria-label="Арабские буквы"></progress>'+
    (completed.size===alphabetUnits.length?'<p class="word-feedback positive">Весь алфавит пройден · 28 букв</p>':'')+
    '<details><summary>Уроки и прогресс</summary>'+alphabetOutline(p,null,completed)+'</details></article>';
}
function letterCards(unit) {
  return '<div class="alphabet-cards">'+unit.pair.map(l=>'<div><strong lang="ar" dir="rtl">'+l.glyph+'</strong><b>'+esc(l.name)+'</b><p>'+esc(l.tip)+'</p><p><bdi lang="ar">'+l.word+'</bdi> · '+l.meaning+'</p>'+button("speak","▷ "+l.name,l.track,"btn soft")+'</div>').join("")+'</div>';
}
function alphabetNext(p,unit) {
  const completed=alphabetProgress(p);
  const next=alphabetUnits.slice(unit.number).find(u=>!completed.has(u.id))||alphabetUnits.find(u=>!completed.has(u.id));
  return (next?button("start","Следующий урок · "+esc(next.title),next.id):'<p class="word-feedback positive">Весь алфавит пройден · 28 букв!</p>')+
    (childEntryProfile?link("#child/"+p,"В мой курс","btn soft"):link(alphabetRoute(p,unit),"Все уроки курса","btn soft"));
}
function alphabetReward(p,unit,event) {
  const library=themeKey()==="library",count=alphabetProgress(p).size;
  return shell(p,"Получилось, "+PEOPLE[p].name+"!",event.task?"Задание от родителя выполнено":"Урок завершён",
    '<div class="prize-card">'+art(library?"bookmark":"key","")+'<div><small>Арабские буквы · Урок '+unit.number+'</small><h2>'+esc(unit.title)+'</h2><p>'+(library?"В твоей азбуке открыта новая страница.":"На дорожке букв открыта новая пара.")+'</p></div></div>'+
    '<p>'+count+' из 14 уроков пройдено.</p><div class="actions">'+alphabetNext(p,unit)+reportLink(p)+'</div>');
}
