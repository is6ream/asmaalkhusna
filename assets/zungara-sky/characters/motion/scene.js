// Sprite rows contain anticipation through a held pose. The return uses the same frames in reverse.
const characterMotion = (() => {
  const sizes = {adam:[156,270], alia:[156,270], bird:[196,187]};
  const gestures = {
    enter:[0,180,35,140], high:[1,210,70,170], low:[2,210,70,170],
    rtl:[3,250,100,190], listen:[4,200,130,180], retry:[5,180,125,180],
    success:[6,230,125,220], warm:[7,220,120,220],
    near:[8,165,55,145], far:[9,165,55,145]
  };
  const sources = new Map();
  const stages = new Map();
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let scope = "", active = null, raf = 0, keyboard = false, speech = null;

  const mouthPositions = {adam:[86,77], alia:[93,76], bird:[128,85]};
  const apertures = {wide:[6.6,3.3], round:[3.4,3.7], narrow:[5.4,1.7]};

  function source(person){
    if(!sources.has(person)){
      const img = new Image();
      img.src = "assets/zungara-sky/characters/motion/" + person + ".webp";
      sources.set(person,img);
    }
    return sources.get(person);
  }

  function paint(stage, row, frame){
    const img = source(stage.dataset.character);
    if(!img.naturalWidth) return false;
    const canvas = stage.querySelector("canvas");
    const [w,h] = sizes[stage.dataset.character];
    const ctx = canvas.getContext("2d");
    const speaking = speech?.stage === stage && !preference.matches;
    const mouthVisible = speaking && (speech.immediate || (row === 0 && frame === 0));
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(img, mouthVisible ? 0 : frame*w,mouthVisible ? 0 : row*h,w,h,0,0,w,h);
    if(mouthVisible) paintMouth(ctx,img,stage.dataset.character,speech.shape);
    stage.dataset.spriteFrame = frame;
    stage.dataset.spriteReady = "";
    return true;
  }

  function paintMouth(ctx,img,person,shape){
    if(!shape) return;
    const [x,y] = mouthPositions[person];
    const [rx,ry] = apertures[shape];
    ctx.save();
    if(person === "bird"){
      // Slide just the lower beak down. The upper beak and cheek retain the original pixels.
      ctx.beginPath();
      ctx.ellipse(x,y+4,10,8,0,0,2*Math.PI);
      ctx.clip();
      ctx.fillStyle = "#552b24";
      ctx.beginPath();
      ctx.ellipse(x,y+1,Math.min(8,rx+3),ry,0,0,Math.PI);
      ctx.fill();
      ctx.drawImage(img,x-11,y+2,22,9,x-11,y+2+ry,22,9);
    } else {
      ctx.translate(x,y);
      ctx.rotate(-0.14);
      ctx.fillStyle = "#783d30";
      ctx.beginPath();
      ctx.ellipse(0,0,rx,ry,0,0,2*Math.PI);
      ctx.fill();
      if(shape !== "narrow"){
        ctx.fillStyle = "#d37e70";
        ctx.beginPath();
        ctx.ellipse(0,ry*.53,rx*.53,ry*.24,0,0,2*Math.PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function stopSpeaking(){
    if(!speech) return;
    const {stage,timer} = speech;
    clearTimeout(timer);
    speech = null;
    delete stage.dataset.speaking;
    repaint(stage);
  }

  function repaint(stage){
    if(active?.stage === stage) paint(stage,active.row,Number(stage.dataset.spriteFrame) || 0);
    else paint(stage,0,0);
  }

  function speak(slot, text, {immediate = false, rate = 1} = {}){
    stopSpeaking();
    const stage = stages.get(slot);
    if(!stage?.isConnected || preference.matches) return null;
    const vowels = /[аеёиоуыэюяaeiou]/gi;
    const shapes = value => Array.from(value.matchAll(vowels), ([v]) =>
      /[оуёюou]/i.test(v) ? "round" : /[иеыi]/i.test(v) ? "narrow" : "wide");
    const state = {stage, immediate, shapes: shapes(text), index:0, shape:null, timer:0};
    if(!state.shapes.length) state.shapes = ["wide","narrow","round"];
    speech = state;
    stage.dataset.speaking = "";
    const beat = () => {
      if(speech !== state) return;
      state.shape = state.shape ? null : state.shapes[state.index++ % state.shapes.length];
      if(immediate || active?.stage !== stage) repaint(stage);
      state.timer = setTimeout(beat, (state.shape ? 106 : 55) / rate);
    };
    beat();
    const end = () => { if(speech === state) stopSpeaking(); };
    return {
      end,
      boundary(index){
        if(speech !== state) return;
        state.index = shapes(text.slice(0,index)).length;
      }
    };
  }

  function idle(stage){
    delete stage.dataset.reaction;
    delete stage.dataset.motionTarget;
    paint(stage,0,0);
  }

  function stop(){
    cancelAnimationFrame(raf);
    if(active) idle(active.stage);
    active = null;
  }

  function mount(root, key){
    const change = scope !== key;
    if(change){
      stopSpeaking();
      stop();
      stages.clear();
      scope = key;
    }
    for(const stage of root.querySelectorAll("[data-motion-slot]")){
      const slot = stage.dataset.motionSlot;
      const previous = stages.get(slot);
      if(previous?.dataset.character === stage.dataset.character){
        stage.replaceWith(previous);
        continue;
      }
      stages.set(slot,stage);
      const img = source(stage.dataset.character);
      if(!paint(stage,0,0)) img.addEventListener("load", () => {
        if(stage.isConnected && active?.stage !== stage) idle(stage);
      },{once:true});
    }
  }

  function play(name, target, slot = "main", gesture = name){
    const stage = stages.get(slot);
    if(!stage?.isConnected) return;
    const now = performance.now();
    const id = [name, target].join("/");
    if(active?.id === id) return;
    const [row, attack, hold, release] = gestures[gesture];
    const end = attack + hold + release;
    const still = preference.matches || keyboard;
    // Within a gesture, retarget from the current frame. A different action replaces it immediately.
    const from = active?.stage === stage && active.row === row ? Number(stage.dataset.spriteFrame) || 0 : 0;
    if(active?.stage !== stage) stop();
    else cancelAnimationFrame(raf);
    const reaction = {id,stage,row};
    active = reaction;
    stage.dataset.reaction = name;
    stage.dataset.motionTarget = target;
    const tick = time => {
      if(active !== reaction) return;
      const elapsed = Math.max(0,time-now);
      if(elapsed >= end){ stop(); return; }
      const p = elapsed < attack ? (from/6) + (1-from/6) * (1 - (1-elapsed/attack)**3)
        : elapsed < attack+hold ? 1
        : (1 - ((elapsed-attack-hold)/release)**2) ** 2;
      const frame = still ? 6 : Math.round(6*p);
      if(stage.dataset.spriteFrame !== String(frame) || elapsed < 32) paint(stage,row,frame);
      raf = requestAnimationFrame(tick);
    };
    paint(stage,row,still ? 6 : from);
    raf = requestAnimationFrame(tick);
  }

  function fromClick(event, action){
    keyboard = event.detail === 0;
    try{ action(); }
    finally{ keyboard = false; }
  }

  preference.addEventListener("change", () => { stopSpeaking(); stop(); });
  return {mount,play,speak,stopSpeaking,fromClick,sizes,preload:() => Object.keys(sizes).forEach(source)};
})();
