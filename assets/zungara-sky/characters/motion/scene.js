const characterMotion = (() => {
  const assetRoot = "assets/zungara-sky/characters/motion/";
  const sizes = {adam:[156,270], alia:[156,270], bird:[196,187]};
  const anatomy = {
    adam:{eyes:[[64,59,18,13],[91,55,12,12]], mouth:[89,77,-0.16], neck:104},
    alia:{eyes:[[57,52,18,17],[88,47,13,15]], mouth:[82,74,-0.14], neck:102},
    bird:{eyes:[[95,68,21,21],[133,59,18,20]], mouth:[130,85,-0.08], neck:123}
  };
  const poses = {lookX:0,lookY:0,headX:0,headY:0,nod:0,arm:0,wrist:0,aim:0,weight:0,tail:0};
  const clamp = (value, min, max) => Math.min(max, Math.max(min,value));
  const ease = value => { const t = clamp(value,0,1); return t*t*(3-2*t); };
  const sources = new Map();
  const stages = new Map();
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let root, scope, selected, focusedSelector, raf = 0, lastTick = 0, keyboard = false, speech;

  function source(person){
    if(!sources.has(person)){
      const img = new Image();
      img.src = assetRoot + person + "-rig.webp";
      sources.set(person,img);
    }
    return sources.get(person);
  }

  function atlasPart(ctx, img, w, h, tile, x = 0, y = 0, width = w, height = h, dx = x, dy = y){
    ctx.drawImage(img,tile*w+x,y,width,height,dx,dy,width,height);
  }

  function drawMouth(ctx, state, level, shape){
    const {person,img,w,h} = state;
    const [x,y,angle] = anatomy[person].mouth;
    const opening = level * (shape === "round" ? 3.9 : 3.3);
    // Keep Adam's original closed smile. Cover it only for an open mouth.
    if(person === "adam"){
      if(level <= .06) return;
      atlasPart(ctx,img,w,h,2,76,69,26,16);
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    if(person === "bird"){
      const beakDrop = 5 * level;
      if(level > .04){
        ctx.fillStyle = "#632e25";
        ctx.beginPath();
        ctx.ellipse(0,1.8,6,Math.max(1,beakDrop),0,0,2*Math.PI);
        ctx.fill();
      }
      ctx.restore();
      atlasPart(ctx,img,w,h,2,118,82,23,15,118,82 + beakDrop);
      return;
    }
    ctx.beginPath();
    if(level > .06){
      const width = shape === "round" ? 3.1 : person === "adam" ? 6.9 : 6.2;
      ctx.ellipse(0,0,width,Math.max(1,opening),0,0,2*Math.PI);
      ctx.fillStyle = "#693a30";
      ctx.fill();
      if(level > .46){
        ctx.beginPath();
        ctx.ellipse(0,opening*.46,width*.46,opening*.27,0,0,2*Math.PI);
        ctx.fillStyle = "#ca7b70";
        ctx.fill();
      }
    }else{
      const half = 7.5;
      ctx.moveTo(-half,-1);
      ctx.quadraticCurveTo(0,2.8,half,-1);
      ctx.strokeStyle = "#784738";
      ctx.lineWidth = 1.45;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAdamArm(ctx,img,w,h,pose){
    // Keep the relaxed shoulder covered by the vest. The turn increases
    // through the upper sleeve, then the forearm bends through the elbow.
    const guide = clamp(pose.aim+12,-12,30);
    const angleAt = y => Math.PI/180 * (
      15*pose.arm*ease((y-100)/20) +
      (63-guide)*pose.arm*ease((y-127)/24) +
      8*pose.wrist*ease((y-150)/23)
    );
    let x = 104, y = 96;
    for(let row = 96; row < 194; row += 2){
      const angle = angleAt(row+1);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(-angle);
      ctx.drawImage(img,3*w+88,row,36,2,88-104,0,36,2.18);
      ctx.restore();
      x += 2*Math.sin(angle);
      y += 2*Math.cos(angle);
    }
  }

  function paint(state, level = 0, shape = "wide"){
    const {stage,canvas,layer,img,person,w,h,pose} = state;
    if(!img.complete || !img.naturalWidth || !stage.isConnected) return;
    const out = canvas.getContext("2d");
    out.clearRect(0,0,w,h);
    if(!level && Object.values(pose).every(value => value === 0)){
      atlasPart(out,img,w,h,0);
    }else{
      const ctx = layer.getContext("2d");
      ctx.clearRect(0,0,w,h);
      if(person === "bird"){
        ctx.save();
        ctx.translate(69,152);
        ctx.rotate(pose.tail * .25);
        ctx.translate(-69,-152);
        atlasPart(ctx,img,w,h,3);
        ctx.restore();
      }
      if(person === "adam") drawAdamArm(ctx,img,w,h,pose);
      atlasPart(ctx,img,w,h,1);
      const model = anatomy[person];
      for(const [x,y,width,height] of model.eyes){
        atlasPart(ctx,img,w,h,2,x,y,width,height,x+pose.lookX*1.9,y+pose.lookY*1.5);
      }
      drawMouth(ctx,state,level,shape);
      // The row offsets blend the head into the torso. The book and the contact
      // points at the ground stay in their original coordinates.
      const limit = person === "bird" ? 166 : model.neck + 26;
      const offset = y => {
        const upper = 1 - ease((y-model.neck+24)/46);
        const cloth = Math.max(0,1-Math.abs(y-model.neck)/25);
        const body = person === "bird" ? 1-ease((y-112)/54) : 0;
        return [
          upper * (6.4*pose.headX + (y-62)*.064*(pose.nod+.4*pose.headY)) + body*8.4*pose.weight
              + (person === "alia" ? cloth*1.7*pose.tail : 0),
          upper * (2.6*pose.headY + 2.9*pose.nod) + body*2.3*Math.abs(pose.weight),
          1 - upper*.055*Math.abs(pose.headX)
        ];
      };
      for(let y = 0; y < limit; y += 4){
        const bottom = Math.min(y+4,limit);
        const [dx,dy,scale] = offset(y);
        const [,nextY] = offset(bottom);
        out.drawImage(layer,0,y,w,bottom-y,(1-scale)*w/2+dx,y+dy,w*scale,bottom+nextY-y-dy+.12);
      }
      const contact = person === "adam" ? 200 : h;
      out.drawImage(layer,0,limit,w,contact-limit,0,limit,w,contact-limit);
      if(contact < h) atlasPart(out,img,w,h,0,0,contact,w,h-contact);
    }
    stage.dataset.spriteReady = "";
    if(level > .06) stage.dataset.speaking = "";
    else delete stage.dataset.speaking;
    state.lastLevel = level;
  }

  function visibleBox(element){
    if(!element?.isConnected) return null;
    const box = element.getBoundingClientRect();
    const viewport = element.closest("main")?.getBoundingClientRect();
    const left = Math.max(0,viewport?.left ?? 0), top = Math.max(0,viewport?.top ?? 0);
    const right = Math.min(innerWidth,viewport?.right ?? innerWidth);
    const bottom = Math.min(innerHeight,viewport?.bottom ?? innerHeight);
    return Math.min(box.right,right)-Math.max(box.left,left) > 4 &&
      Math.min(box.bottom,bottom)-Math.max(box.top,top) > 4 ? box : null;
  }

  function readingPoint(element, progress){
    const words = [...element.querySelectorAll(".kword")];
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = [...range.getClientRects()].filter(rect => rect.width > 5);
    const boxes = words.length ? words.map(word => word.getBoundingClientRect()) : lines;
    const path = boxes.flatMap(box => [[box.right,box.top+box.height/2],[box.left,box.top+box.height/2]]);
    if(!path.length) return null;
    const position = clamp(progress,0,1)*(path.length-1);
    const index = Math.floor(position), ratio = position-index;
    const [x,y] = path[index], [nx,ny] = path[index+1] || path[index];
    return [x+(nx-x)*ratio,y+(ny-y)*ratio];
  }

  function guide(state, action, elapsed){
    const element = action.selector && root.querySelector(action.selector);
    const target = visibleBox(element);
    const actor = visibleBox(state.canvas);
    if(!target || !actor || actor.width < 48 || actor.height < 55) return null;
    const normal = [target.left+target.width/2,target.top+target.height/2];
    const [x,y] = action.kind === "read" ? readingPoint(element,(elapsed-80)/760) || normal : normal;
    const {w,h,person} = state;
    const scale = Math.min(actor.width/w,actor.height/h);
    const eyeX = actor.left+actor.width/2+(anatomy[person].eyes[0][0]-w/2)*scale;
    const eyeY = actor.bottom-(h-anatomy[person].eyes[0][1])*scale-(person === "bird" ? (actor.height-h*scale)/2 : 0);
    const shoulderX = actor.left+actor.width/2+(96-w/2)*scale;
    const shoulderY = actor.bottom-(h-108)*scale;
    const aim = clamp(Math.atan2(y-shoulderY,Math.max(x-shoulderX,12))*180/Math.PI,-35,33);
    const vertical = (y-eyeY)/Math.max(36,h*scale*.42);
    return [Math.tanh((x-eyeX)/Math.max(70,actor.width*1.45)),
      vertical/(1+Math.abs(vertical)),aim];
  }

  function goals(state,time){
    const action = state.action;
    if(!action) return poses;
    const t = time-action.start;
    const gesture = action.kind;
    const point = guide(state,action,t);
    const desired = {...poses};
    if(point){
      [desired.lookX,desired.lookY] = point;
      [state.stage.dataset.gazeX,state.stage.dataset.gazeY] = point.map(value => value.toFixed(2));
      const head = ease((t-60)/135);
      desired.headX = point[0]*head;
      desired.headY = point[1]*head;
      if(gesture === "point" || gesture === "read"){
        if(state.person === "adam" && point[0] > .15){
          // Lift from the shoulder after the look, then ease down with the
          // hand trailing the arm during the release.
          const lift = ease((t-105)/165);
          const lower = ease((t-(gesture === "read" ? 710 : 350))/210);
          desired.arm = .98*lift*(1-lower);
          desired.aim = point[2];
          desired.wrist = -.27*ease((t-235)/95)+.66*ease((t-430)/150);
          desired.wrist *= desired.arm + .2*(1-ease((t-590)/130));
        }
        if(state.person === "alia"){
          desired.nod = .9*ease((t-140)/200)*(1-ease((t-430)/270));
          desired.tail = .65*ease((t-240)/230)*(1-ease((t-550)/280));
        }
      }
      if(state.person === "bird"){
        desired.nod = .72*ease((t-85)/150)*(1-ease((t-310)/225));
        desired.tail = -.55*ease((t-175)/200)*(1-ease((t-415)/260));
      }
    }else{
      delete state.stage.dataset.gazeX;
      delete state.stage.dataset.gazeY;
    }
    if(gesture === "joy"){
      desired.weight = -.5*ease(t/130) + 1.35*ease((t-135)/190) - .85*ease((t-395)/230);
      desired.nod = -.65*ease((t-100)/150)*(1-ease((t-370)/250));
      desired.tail = 1.1*ease((t-185)/230)*(1-ease((t-510)/260));
    }
    if(t >= action.end){
      delete state.stage.dataset.reaction;
      if(!point || !action.follow) state.action = null;
    }
    return desired;
  }

  function animate(time){
    raf = 0;
    const dt = Math.min(45,lastTick ? time-lastTick : 16.67);
    lastTick = time;
    let moving = false;
    for(const state of stages.values()){
      if(!state.stage.isConnected) continue;
      const desired = goals(state,time);
      let changed = false;
      for(const name of Object.keys(poses)){
        const prev = state.pose[name];
        const delta = desired[name]-prev;
        const next = Math.abs(delta) < .005 ? desired[name] :
          prev+delta*(1-Math.exp(-dt/(name.startsWith("look") ? 24 : name === "tail" ? 92 : 66)));
        state.pose[name] = next;
        changed ||= next !== prev;
      }
      const current = speech?.state === state && !preference.matches ? speech.sample(time) : null;
      const level = current?.level || 0;
      if(changed || level !== state.lastLevel || (level && current.shape !== state.lastShape)){
        paint(state,level,current?.shape);
        state.lastShape = current?.shape;
      }
      moving ||= changed || Boolean(state.action && time-state.action.start < state.action.end);
    }
    if(moving || speech) raf = requestAnimationFrame(animate);
    else lastTick = 0;
  }

  function wake(){
    if(!raf) raf = requestAnimationFrame(animate);
  }

  function stopSpeaking(){
    const previous = speech;
    speech = null;
    if(previous){
      delete previous.state.stage.dataset.speaking;
      paint(previous.state);
    }
  }

  function startSpeech(slot,sample){
    stopSpeaking();
    const state = stages.get(slot);
    if(!state?.stage.isConnected || preference.matches) return () => {};
    const session = {state,sample};
    speech = session;
    wake();
    return () => { if(speech === session) stopSpeaking(); };
  }

  function synthesize(slot,text,rate){
    let speaking = true;
    let began = 0, duration = 0, shape = "wide";
    const end = startSpeech(slot,time => {
      if(!speaking || window.speechSynthesis?.paused) return null;
      const progress = (time-began)/duration;
      return {level:progress >= 0 && progress < 1 ? .59*Math.sin(Math.PI*progress) : 0,shape};
    });
    return {
      end,
      boundary(index){
        if(!speaking) return;
        const word = text.slice(index).match(/^[\p{L}\p{M}-]+/u)?.[0] || "";
        const vowel = word.match(/[аеёиоуыэюяaeiou]/i)?.[0] || "";
        shape = /[оуёюou]/i.test(vowel) ? "round" : "wide";
        began = performance.now();
        duration = clamp((70+word.length*17)/rate,110,300);
      },
      pause(){
        speaking = false;
        duration = 0;
        if(speech?.state === stages.get(slot)) paint(speech.state);
      },
      resume(){ speaking = true; }
    };
  }

  function mark(selector){
    focusedSelector = selector;
    root?.querySelector("[data-motion-focus]")?.removeAttribute("data-motion-focus");
    if(selector) root?.querySelector(selector)?.setAttribute("data-motion-focus","");
  }

  function clearAim(){
    for(const state of stages.values()){
      state.action = null;
      delete state.stage.dataset.reaction;
      delete state.stage.dataset.motionTarget;
      delete state.stage.dataset.gazeX;
      delete state.stage.dataset.gazeY;
    }
    selected = null;
  }

  function play(kind, selector, slot = "main", {markTarget = true, follow = true} = {}){
    const state = stages.get(slot);
    const current = selected === state && state?.action?.kind === kind ? state.action : null;
    clearAim();
    mark(markTarget ? selector : null);
    if(!state?.stage.isConnected || preference.matches || keyboard || kind === "feedback"){
      wake();
      return;
    }
    const now = performance.now();
    // Fast taps move the eyes to the latest target while an arm already in
    // flight finishes its arc. A fully lowered arm prepares a fresh gesture.
    const carry = current && kind === "point" ? Math.min(250,now-current.start) : 0;
    const end = {point:650,read:1030,look:430,joy:810}[kind];
    state.action = {kind,selector,follow:follow && kind !== "joy",start:now-carry,end};
    state.stage.dataset.reaction = kind;
    if(selector) state.stage.dataset.motionTarget = selector;
    selected = state;
    wake();
  }

  function mount(container,key){
    root = container;
    const preserve = scope === key;
    if(!preserve){
      stopSpeaking();
      clearAim();
      mark(null);
      stages.clear();
      scope = key;
    }
    const seen = new Set();
    for(const stage of root.querySelectorAll("[data-motion-slot]")){
      const {motionSlot:slot,character:person} = stage.dataset;
      seen.add(slot);
      const previous = stages.get(slot);
      if(previous?.person === person){
        stage.replaceWith(previous.stage);
        continue;
      }
      const [w,h] = sizes[person];
      const canvas = stage.querySelector("canvas");
      const layer = document.createElement("canvas");
      layer.width = w;
      layer.height = h;
      const img = source(person);
      const state = {stage,canvas,layer,img,person,w,h,pose:{...poses},lastLevel:0};
      stages.set(slot,state);
      if(img.complete) paint(state);
      else img.addEventListener("load",() => paint(state),{once:true});
    }
    for(const [slot,state] of stages) if(!seen.has(slot)){
      if(speech?.state === state) stopSpeaking();
      stages.delete(slot);
    }
    if(preserve) mark(focusedSelector);
    wake();
  }

  function fromClick(event, action){
    keyboard = event.detail === 0;
    try{ action(); }
    finally{ keyboard = false; }
  }

  preference.addEventListener("change", () => { stopSpeaking(); clearAim(); wake(); });
  addEventListener("resize",wake);
  document.addEventListener("scroll",wake,true);
  return {mount,play,startSpeech,synthesize,stopSpeaking,fromClick,sizes,preload:source};
})();
