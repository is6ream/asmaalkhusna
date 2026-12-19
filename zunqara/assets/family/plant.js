"use strict";

const PLANT_PREDICTIONS = {window:"У окна", shelf:"В глубине комнаты", unsure:"Пока не знаю"};
function leafCount(n) {
  return '<b>'+n+'</b><span class="leaf-marks" aria-hidden="true">'+'<i></i>'.repeat(n)+'</span>';
}

function plantLesson(p, draft) {
  const stage = "Мир вокруг нас · Шаг " + (draft.step + 1) + " из 3";
  if (draft.step === 0) {
    return shell(p,"Что нужно растению?",stage,
      '<div class="plant-cover">'+catalogImage("nature","Молодой зелёный росток")+'</div>'+
      '<p>У двух одинаковых ростков фасоли по два листа. Один поставили у светлого окна, другой — в глубине комнаты. Поливают их одинаково.</p>'+
      '<h2>Где появится больше новых листьев?</h2><p>Сначала сделай предположение.</p><div class="plant-options">'+
      Object.entries(PLANT_PREDICTIONS).map(([value,label])=>button("plantGuess",label,value,"btn soft")).join("")+'</div>');
  }
  if (draft.step === 1) {
    return shell(p,"Сравни два ростка",stage,
      '<p>В учебном примере прошла неделя. Посмотри, как изменилось число листьев.</p>'+
      '<table class="plant-table"><caption>Дневник наблюдений</caption><thead><tr><th scope="col">Место</th><th scope="col">В начале</th><th scope="col">Через неделю</th></tr></thead>'+
      '<tbody><tr><th scope="row">У окна</th><td>'+leafCount(2)+'</td><td>'+leafCount(4)+'</td></tr><tr><th scope="row">В глубине комнаты</th><td>'+leafCount(2)+'</td><td>'+leafCount(2)+'</td></tr></tbody></table>'+
      '<p class="muted">Твоё предположение — «'+PLANT_PREDICTIONS[draft.prediction]+'».</p><h2>Где появилось больше новых листьев?</h2>'+
      (draft.compareHelp?'<p class="word-feedback" role="status">Сравни две строки. У окна было два листа, а стало четыре.</p>':'')+
      '<div class="plant-options">'+button("plantCompare","У окна","window","btn soft")+button("plantCompare","В глубине комнаты","shelf","btn soft")+button("plantCompare","Поровну","equal","btn soft")+'</div>');
  }
  return shell(p,"Как позаботиться о ростке?",stage,
    '<p class="word-feedback positive">В примере у окна появились два новых листа. Зелёному ростку нужен свет, чтобы расти.</p>'+
    '<h2>Земля в горшке ещё влажная. Что сделаешь?</h2>'+
    (draft.careHelp?'<p class="word-feedback" role="status">Сейчас влаги достаточно. Проверь землю ещё раз позже.</p>':'')+
    '<div class="plant-options">'+button("plantCare","Сразу добавлю воды","water","btn soft")+button("plantCare","Проверю землю позже","wait","btn soft")+'</div>');
}

function handlePlant(action, value, d) {
  if (d.step===0 && action==="plantGuess" && Object.hasOwn(PLANT_PREDICTIONS,value)) {
    changeDraft({step:1,prediction:value});
  } else if (d.step===1 && action==="plantCompare") {
    changeDraft(value==="window"?{step:2}:{compareHelp:true});
  } else if (d.step===2 && action==="plantCare") {
    if (value==="wait") {
      finish("Сравнение двух ростков и выбор ухода завершены.",{
        prediction:d.prediction,compareHelp:!!d.compareHelp,careHelp:!!d.careHelp
      });
    } else changeDraft({careHelp:true});
  }
}

function plantReward(p) {
  return shell(p,"Первое наблюдение","Мир вокруг нас · Урок завершён",
    '<div class="plant-cover">'+catalogImage("nature","Росток с зелёными листьями")+'</div>'+
    '<h2>Твой дневник ростка открыт</h2><p>Теперь можно понаблюдать за настоящим растением. Вместе со взрослым посчитайте листья и запишите, сколько их сегодня.</p>'+
    '<div class="actions">'+link("#plantlog/"+p,"Открыть дневник ростка")+reportLink(p)+link("#child/"+p,"В мой кабинет","btn soft")+'</div>');
}

function plantDateKey(d) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}

function plantLog(p) {
  const now=new Date(), today=plantDateKey(now);
  const rows=entries(p).filter(e=>e.type==="plantLog").sort((a,b)=>b.day.localeCompare(a.day));
  const current=rows.find(row=>row.day===today);
  const weekly=reportLink(p);
  let content='<p>Выберите один росток. Считайте листья на нём в разные дни, чтобы сравнить записи.</p>';
  if (!done(p,"nature")) {
    return shell(p,"Дневник ростка","Наблюдение дома",content+'<p>Пройдите урок «Что нужно растению?», чтобы начать дневник.</p>'+(childEntryProfile?link("#child/"+p,"В мой курс"):link("#course/"+p+"/nature","Открыть урок")));
  }
  const dateLabel=new Intl.DateTimeFormat("ru",{day:"numeric",month:"long",year:"numeric"});
  if(!childEntryProfile)content+='<form id="plant-log" class="plant-form panel"><p class="kicker">Заполняет родитель · '+dateLabel.format(now)+'</p>'+
    '<label class="field" for="leaf-count">Сколько листьев насчитали сегодня?</label>'+
    '<input id="leaf-count" name="leaves" type="number" min="0" step="1" inputmode="numeric" required value="'+(current?current.leaves:'')+'">'+
    '<button class="btn">'+(current?'Обновить запись':'Сохранить наблюдение')+'</button></form>';
  if (rows.length) {
    content+='<section class="section"><h2>Наблюдения семьи</h2><ul class="answer-report">'+rows.map(row=>
      '<li><span>'+dateLabel.format(new Date(row.time))+'</span><b>Листьев: '+row.leaves+'</b></li>').join("")+'</ul>';
    if(rows.length>1){
      const change=rows[0].leaves-rows[1].leaves;
      content+='<p>'+(!change?'В двух последних записях одинаковое число листьев.':'По сравнению с предыдущей записью листьев стало '+(change>0?'больше':'меньше')+' на '+Math.abs(change)+'.')+'</p>';
    } else content+='<p>Когда появится запись за другой день, здесь можно будет сравнить числа.</p>';
    content+='</section>';
  }
  return shell(p,"Дневник ростка","Наблюдение дома · "+PEOPLE[p].name,content+'<div class="actions">'+weekly+'</div>');
}

function savePlantLog(p, field) {
  const leaves=field.valueAsNumber;
  if(!done(p,"nature")||!Number.isSafeInteger(leaves)||leaves<0){field.focus();return;}
  const now=new Date(), day=plantDateKey(now), id="plant-log-"+p+"-"+day;
  save("event."+id,{id,profile:p,type:"plantLog",source:"parent",time:now.getTime(),day,leaves,task:null,result:"Семья посчитала листья на своём растении. Записано: "+leaves+"."});
  render();notice("Наблюдение сохранено в дневнике.");
}
