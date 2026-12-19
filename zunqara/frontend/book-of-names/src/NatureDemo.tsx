import { useState } from 'react';
import { Icon } from './ui';
import { platformArt } from './platform-theme';

const guesses = ['У окна', 'В глубине комнаты', 'Пока не знаю'];

export function NatureDemo({ onBack }: { onBack: () => void }) {
  const [stage, setStage] = useState(0);
  const [guess, setGuess] = useState('');
  const [help, setHelp] = useState('');
  function advance(next: number) { setStage(next); setHelp(''); }
  return <>
    <p className="muted">Мир вокруг нас · пробное занятие</p>
    {stage === 0 && <>
      <h1>Что нужно растению?</h1>
      <img className="platform-cover" src={platformArt('nature.jpg')} alt="Молодой зелёный росток" />
      <p>У двух ростков фасоли по два листа. Один поставили у светлого окна, другой — в глубине комнаты. Поливают их одинаково.</p>
      <h2>Где появится больше новых листьев?</h2>
      {guesses.map(answer => <button key={answer} className="secondary" onClick={() => { setGuess(answer); advance(1); }}>
        {answer}</button>)}
    </>}
    {stage === 1 && <>
      <h1>Сравни два ростка</h1>
      <p>В учебном примере прошла неделя. Сравни, как изменилось число листьев.</p>
      <table className="nature-table panel">
        <caption>Дневник наблюдений</caption>
        <thead><tr><th scope="col">Место</th><th scope="col">В начале</th><th scope="col">Через неделю</th></tr></thead>
        <tbody><tr><th scope="row">У окна</th><td>2</td><td>4</td></tr>
          <tr><th scope="row">В глубине комнаты</th><td>2</td><td>2</td></tr></tbody>
      </table>
      <p>Твоё предположение · {guess}</p><h2>Где появилось больше новых листьев?</h2>
      {['У окна', 'В глубине комнаты', 'Поровну'].map((answer, index) => <button key={answer} className="secondary" onClick={() =>
        index === 0 ? advance(2) : setHelp('Сравни две строки. У окна было два листа, а стало четыре.')}>{answer}</button>)}
    </>}
    {stage === 2 && <>
      <h1>Как позаботиться о ростке?</h1>
      <p>В примере у окна появились два новых листа. Зелёному ростку нужен свет, чтобы расти.</p>
      <h2>Земля в горшке ещё влажная. Что сделаешь?</h2>
      <button className="secondary" onClick={() => setHelp('Сейчас влаги достаточно. Проверь землю ещё раз позже.')}>Сразу добавлю воды</button>
      <button className="primary" onClick={() => advance(3)}>Проверю землю позже</button>
    </>}
    {stage === 3 && <>
      <h1>Первое наблюдение</h1>
      <img className="platform-cover" src={platformArt('nature.jpg')} alt="Зелёный росток" />
      <p>Попробуйте вместе посчитать листья настоящего растения и записать результат в дневник.</p>
      <button className="primary" onClick={onBack}>В каталог <Icon name="next" /></button>
    </>}
    {help && <p className="panel" role="status">{help}</p>}
  </>;
}
