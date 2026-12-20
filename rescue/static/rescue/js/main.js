const $ = (selector) => document.querySelector(selector);
const modal = $('#game-modal'); const gameForm = $('#game-form'); const game = $('#game'); const otterNameInput = $('#otter-name');
otterNameInput.value = localStorage.getItem('otter-rescue-name') || 'Nala';
const canvas = $('#otter-canvas'); const context = canvas.getContext('2d'); const readyModal = $('#ready-modal');
const hud = { trash: $('#trash-count'), shells: $('#shell-count'), enemies: $('#enemy-count'), health: $('#health-count'), score: $('#score-count'), timer: $('#game-timer'), level: $('#game-level'), message: $('#game-message'), goal: $('#bonus-goal'), best: $('#best-score'), summary: $('#game-summary') };
const pauseButton = $('#pause-game');
const soundToggle = $('#sound-toggle'); const soundVolume = $('#sound-volume'); const soundVolumeValue = $('#sound-volume-value');
const sound = {
  enabled: localStorage.getItem('otter-rescue-sound-enabled') !== 'false',
  volume: Number(localStorage.getItem('otter-rescue-sound-volume') ?? 60),
  musicEnabled: localStorage.getItem('otter-rescue-music-enabled') !== 'false',
  musicVolume: Number(localStorage.getItem('otter-rescue-music-volume') ?? 35),
  context: null,
  musicTimer: null,
  musicNote: 0,
  unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!this.context) this.context = new AudioContext();
    if (this.context.state === 'suspended') this.context.resume();
  },
  play(notes, type = 'sine', group = 'effects', level = 1) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || (group === 'music' ? !this.musicEnabled : !this.enabled)) return;
    this.unlock();
    if (!this.context) return;
    const start = this.context.currentTime;
    const amplitude = (group === 'music' ? this.musicVolume / 2200 : this.volume / 1000) * level;
    notes.forEach(([frequency, offset = 0, duration = .12]) => {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start + offset);
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(Math.max(.001, amplitude), start + offset + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, start + offset + duration);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + duration + .02);
    });
  },
  startMusic() {
    this.unlock();
    if (!this.context || !this.musicEnabled || this.musicTimer !== null) return;
    const melody = [262, 330, 392, 330, 294, 349, 440, 392];
    const play = () => {
      if (!world.playing || world.paused || !this.musicEnabled) return;
      this.play([[melody[this.musicNote++ % melody.length], 0, .55]], 'triangle', 'music');
    };
    play();
    this.musicTimer = window.setInterval(play, 750);
  },
  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  },
  sync() {
    if (world.playing && !world.paused && this.musicEnabled) this.startMusic();
    else this.stopMusic();
  },
};
function updateSoundControls() {
  soundToggle.setAttribute('aria-pressed', String(sound.enabled));
  soundToggle.textContent = sound.enabled ? '♬ Sonido: sí' : '♬ Sonido: no';
  soundVolume.value = sound.volume;
  soundVolumeValue.textContent = `${sound.volume}%`;
  $('#music-enabled').checked = sound.musicEnabled;
  $('#music-volume').value = sound.musicVolume;
  $('#music-output').textContent = `${sound.musicVolume}%`;
  $('#effects-enabled').checked = sound.enabled;
  $('#effects-volume').value = sound.volume;
  $('#effects-output').textContent = `${sound.volume}%`;
}
const world = { width: canvas.width, height: canvas.height, keys: {}, playing: false, paused: false, mode: 'En equipo', difficulty: 'Curiosa', scene: 'Delta al atardecer', otterName: otterNameInput.value, tick: 0, level: 1, spawn: 0 };
const difficultyLevels = {
  'Curiosa': { enemySpeed: 1, playerSpeed: 4.2, enemyCount: 5, spawnReduction: 0, startingHealth: 3 },
  'Nadadora': { enemySpeed: 1.16, playerSpeed: 3.9, enemyCount: 6, spawnReduction: 6, startingHealth: 3 },
  'Guardiana': { enemySpeed: 1.35, playerSpeed: 3.6, enemyCount: 7, spawnReduction: 12, startingHealth: 3 },
  'Experta': { enemySpeed: 1.58, playerSpeed: 3.35, enemyCount: 8, spawnReduction: 18, startingHealth: 2 },
  'Maestra': { enemySpeed: 1.82, playerSpeed: 3.1, enemyCount: 9, spawnReduction: 24, startingHealth: 1 }
};
let player, trash, shells, enemies, currents, home, dam, bonuses, animation;
const random = (min, max) => Math.random() * (max - min) + min;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const highScore = () => Number(localStorage.getItem('otter-rescue-high-score') || 0);
const difficultyBase = () => (difficultyLevels[world.difficulty] || difficultyLevels.Curiosa).enemySpeed;
const difficultyConfig = () => difficultyLevels[world.difficulty] || difficultyLevels.Curiosa;
const isDefence = () => world.mode === 'Defensa de represa';
const isFreeExplore = () => world.mode === 'Exploración libre';
function updateBest(score = highScore()) { hud.best.textContent = `${score} puntos`; }
const LANE_BASELINES=[365,500],LANE_SCALES=[.82,1.18];
function normalizeLane(lane){return Math.max(0,Math.min(1,Math.round(Number(lane)||0)));}
function laneCenter(lane){return LANE_BASELINES[normalizeLane(lane)];}
function depthScale(lane){return LANE_SCALES[normalizeLane(lane)];}
function laneY(lane){return laneCenter(lane)-10*depthScale(lane);}
function applyLane(entity,lane){entity.lane=normalizeLane(lane);entity.scale=depthScale(entity.lane);entity.y=laneY(entity.lane);return entity;}
function collisionRadius(a,b){if(a.lane!==b.lane)return 0;return ((a.radius||0)+(b.radius||0))*depthScale(a.lane);}

function scenePalette() {
  return {
    'Delta al atardecer': ['#ffc66e', '#ff9f75', '#42aeb8', '#438f77'],
    'Laguna de juncos': ['#d4f1bd', '#80c89d', '#2697aa', '#487e5d'],
    'Bosque inundado': ['#bdd7c3', '#718f6a', '#397f8a', '#365642'],
    'Estuario nocturno': ['#172a50', '#55457e', '#1d738e', '#1c4c62'],
    'Cascada cristalina': ['#d7f7fa', '#87d6e0', '#279bb2', '#4d9d94']
  }[world.scene] || ['#ffc66e', '#ff9f75', '#42aeb8', '#438f77'];
}

function resetGame(){
 const layouts={
 'Delta al atardecer':[[0,170],[1,245],[0,340],[1,425],[0,520],[1,610],[0,700],[1,790],[0,875],[1,925]],
 'Laguna de juncos':[[1,160],[0,255],[1,350],[0,445],[1,535],[0,625],[1,715],[0,805],[1,885],[0,940]],
 'Bosque inundado':[[0,175],[1,260],[0,355],[1,445],[0,535],[1,625],[0,715],[1,805],[0,890],[1,945]],
 'Estuario nocturno':[[1,165],[0,255],[1,350],[0,445],[1,540],[0,635],[1,725],[0,815],[1,900],[0,950]],
 'Cascada cristalina':[[0,175],[1,265],[0,360],[1,450],[0,545],[1,635],[0,725],[1,815],[0,900],[1,950]]
 }[world.scene]||[[0,170],[1,245],[0,340],[1,425],[0,520],[1,610],[0,700],[1,790],[0,875],[1,925]];
 player=applyLane({x:125,radius:25,health:difficultyConfig().startingHealth,collected:0,shells:0,score:0,invincible:0,shield:0},1);
 home={x:915,y:laneY(0),radius:46};dam={x:92,y:335,health:100,maxHealth:100,branches:0};
 trash=layouts.map(([lane,x],i)=>applyLane({x,type:['can','bag','bottle'][i%3],baseRadius:i%3===1?17:14,radius:14,taken:false},lane));
 shells=layouts.slice(0,5).map(([lane,x],i)=>applyLane({x:x+(i%2?25:-25),baseRadius:12,radius:12,taken:false},lane));
 const sets={'Bosque inundado':[[0,420,62,.5],[1,690,62,.35]],'Estuario nocturno':[[0,620,58,.55],[1,360,58,.45]],'Cascada cristalina':[[0,500,65,.7],[1,720,65,.5]]};
 currents=(sets[world.scene]||[[0,330,60,.45],[1,700,60,.35]]).map(([lane,x,radius,dx])=>applyLane({x,radius,dx,baseRadius:radius},lane));
 enemies=isDefence()||isFreeExplore()?[]:Array.from({length:difficultyConfig().enemyCount},(_,i)=>roamingEnemy(i));
 bonuses=[];world.tick=0;world.level=1;world.spawn=0;world.playing=true;world.paused=false;
 pauseButton.textContent='Ⅱ';pauseButton.setAttribute('aria-label','Pausar partida');pauseButton.setAttribute('aria-pressed','false');
 const goals={'En equipo':'Reuní los residuos y avanzá hasta la madriguera.','Exploración libre':'Explorá los dos carriles horizontales y recogé lo que encuentres.','Defensa de represa':'Protegé la represa y reuní ramas.','Contrarreloj':'Tenés 90 segundos: reuní tantos residuos y conchas como puedas.','Rescate de fauna':'Reuní todos los residuos y las cinco conchas; después llegá a la madriguera.'};
 hud.goal.textContent=goals[world.mode]||goals['En equipo'];updateHud(isDefence()?'¡Dos carriles horizontales con distinta profundidad! Interceptá amenazas y reuní recursos.':goals[world.mode]);
}
function roamingEnemy(index){
 const kinds=world.scene==='Estuario nocturno'?['jellyfish','eel','gull','crab']:world.scene==='Bosque inundado'?['beaver','eel','crab','gull']:['gull','crab','eel','turtle'];
 const kind=kinds[index%kinds.length],lane=index%2,x=170+(index*137)%650;
 return applyLane({x,kind,baseRadius:kind==='beaver'?25:kind==='jellyfish'?19:21,radius:21,speed:random(.75,1.25)*difficultyBase(),direction:index%2?1:-1,wave:index*2},lane);
}
function spawnDefence(){
 const level=1+Math.floor(world.tick/600);if(level>world.level){world.level=level;sound.play([[392,0,.12],[523,.13,.18]],'triangle');updateHud(`¡Oleada ${level}! Las amenazas avanzan por los dos carriles.`);}
 const interval=Math.max(26,112-world.level*7-difficultyConfig().spawnReduction);if(++world.spawn<interval)return;world.spawn=0;
 const lane=Math.random()<.5?0:1,x=1020,roll=Math.random();
 if(roll<.22){bonuses.push(applyLane({x,kind:Math.random()<.5?'branch':'heart',radius:15,speed:2.1+world.level*.08},lane));return;}
 const kinds=['log','plastic','beaver','gull','eel'],kind=kinds[Math.floor(Math.random()*Math.min(kinds.length,2+Math.ceil(world.level/2)))];
 enemies.push(applyLane({x,kind,radius:kind==='log'?25:21,speed:(1.55+world.level*.13)*difficultyBase(),direction:-1,wave:random(0,6),attacking:true},lane));
}
function updateHud(message) {
  hud.trash.textContent = isDefence() ? `${dam.branches} ramas` : `${player.collected} / ${trash.length}`;
  hud.shells.textContent = isDefence() ? `${Math.ceil(dam.health)}%` : `${player.shells} / ${shells.length}`;
  hud.enemies.textContent = isDefence() ? `${enemies.length} · ${world.level}` : enemies.length;
  hud.health.textContent = player.health; hud.score.textContent = player.score;
  hud.timer.textContent = `${Math.floor(world.tick / 3600)}:${String(Math.floor(world.tick / 60) % 60).padStart(2, '0')}`;
  hud.level.textContent = world.level;
  if (message) hud.message.textContent = message;
}

// ---------- Visual-only rendering helpers (shared look between Lost Duck and Baby Otter) ----------
function rgbOf(c){if(Array.isArray(c))return c;const n=parseInt(c.slice(1),16);return [n>>16&255,n>>8&255,n&255];}
function mixRgb(a,b,k){const A=rgbOf(a),B=rgbOf(b);return A.map((v,i)=>v+(B[i]-v)*k);}
function rgba(c,a=1){const [r,g,b]=rgbOf(c);return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;}
function blob(g,x,y,r){g.moveTo(x+r,y);g.arc(x,y,r,0,Math.PI*2);}
// The heron: the bird both games share. Drawn facing right, feet near y=33, beak tip near x=41.
function drawHeron(g,t){
  const bob=Math.sin(t*.003)*1.1,sway=Math.sin(t*.0042)*1.4;
  g.save();g.translate(0,bob);g.lineCap='round';g.lineJoin='round';
  g.fillStyle='rgba(18,71,85,.16)';g.beginPath();g.ellipse(-11,34,25,4.5,0,0,Math.PI*2);g.fill();
  g.strokeStyle='rgba(232,255,250,.58)';g.lineWidth=1.6;g.beginPath();g.ellipse(-19,33,9+Math.sin(t*.004)*1.5,2.4,0,0,Math.PI*2);g.ellipse(-3,32,8+Math.cos(t*.004)*1.5,2.2,0,0,Math.PI*2);g.stroke();
  g.strokeStyle='#c9964e';g.lineWidth=2.4;g.beginPath();g.moveTo(-18,12);g.lineTo(-17,22);g.lineTo(-20,33);g.moveTo(-6,13);g.lineTo(-4,23);g.lineTo(-3,32);g.stroke();
  g.lineWidth=1.6;g.beginPath();g.moveTo(-20,33);g.lineTo(-27,35);g.moveTo(-20,33);g.lineTo(-15,35);g.moveTo(-3,32);g.lineTo(-9,34);g.moveTo(-3,32);g.lineTo(3,34);g.stroke();
  g.fillStyle='#8497a3';g.beginPath();g.moveTo(-26,-2);g.quadraticCurveTo(-42,2,-47,11);g.quadraticCurveTo(-34,11,-24,8);g.closePath();g.fill();
  const bodyG=g.createLinearGradient(-30,-12,6,16);bodyG.addColorStop(0,'#cfdadf');bodyG.addColorStop(.55,'#a4b6bf');bodyG.addColorStop(1,'#788d99');
  g.fillStyle=bodyG;g.beginPath();g.ellipse(-13,2,21,12.5,-.28,0,Math.PI*2);g.fill();
  g.fillStyle='rgba(247,245,238,.88)';g.beginPath();g.ellipse(-6,8,13,6,-.2,0,Math.PI*2);g.fill();
  g.fillStyle='#6f8491';g.beginPath();g.ellipse(-16,2,16,8.5,-.3,0,Math.PI*2);g.fill();
  g.fillStyle='#8fa3af';for(let i=0;i<3;i++){g.beginPath();g.ellipse(-21+i*6,1+i*1.6,7,4,-.35,0,Math.PI*2);g.fill();}
  g.fillStyle='#27323a';g.beginPath();g.moveTo(-28,3);g.lineTo(-41,9);g.lineTo(-38,3);g.lineTo(-42,-1);g.lineTo(-29,-1);g.closePath();g.fill();
  g.strokeStyle='#f6f3ea';g.lineWidth=7;g.beginPath();g.moveTo(-3,-5);g.bezierCurveTo(-15,-12,6,-12,-1,-20);g.bezierCurveTo(-4,-24,4+sway*.3,-25,6+sway,-27);g.stroke();
  g.strokeStyle='rgba(75,92,102,.5)';g.lineWidth=1.2;g.setLineDash([2,3]);g.beginPath();g.moveTo(-2,-7);g.bezierCurveTo(-8,-11,2,-13,-1,-19);g.stroke();g.setLineDash([]);
  g.fillStyle='#fbf8f1';g.beginPath();g.ellipse(8+sway,-27,8,6.5,-.1,0,Math.PI*2);g.fill();
  g.strokeStyle='#27323a';g.lineWidth=3;g.beginPath();g.moveTo(10+sway,-30.5);g.quadraticCurveTo(sway,-33.5,-14,-31);g.stroke();
  g.lineWidth=1.6;g.beginPath();g.moveTo(5+sway,-30.5);g.quadraticCurveTo(-4,-36,-19,-37);g.stroke();
  g.fillStyle='#f2b13d';g.beginPath();g.moveTo(14+sway,-29);g.lineTo(41+sway*.5,-22.5);g.lineTo(14+sway,-23);g.closePath();g.fill();
  g.fillStyle='#d98b2b';g.beginPath();g.moveTo(14+sway,-25.2);g.lineTo(39+sway*.5,-22.6);g.lineTo(14+sway,-23);g.closePath();g.fill();
  g.fillStyle='#f7d44a';g.beginPath();g.arc(11+sway,-28,2.7,0,Math.PI*2);g.fill();
  g.fillStyle='#1f2a33';g.beginPath();g.arc(11.6+sway,-28,1.4,0,Math.PI*2);g.fill();
  g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(12.1+sway,-28.6,.55,0,Math.PI*2);g.fill();
  g.restore();
}
// Distant heron in flight (same species, silhouette only), used as living background.
function drawFlyingHeron(g,x,y,s,phase,alpha=.85){
  const flap=Math.sin(phase),tip=-15*flap;
  g.save();g.translate(x,y);g.scale(s,s);g.globalAlpha=alpha;g.lineCap='round';
  g.fillStyle='#3d5160';g.strokeStyle='#3d5160';
  g.beginPath();g.ellipse(0,0,13,4,-.05,0,Math.PI*2);g.fill();
  g.lineWidth=3;g.beginPath();g.moveTo(10,-1);g.quadraticCurveTo(15,-4,18,-2);g.stroke();
  g.fillStyle='#d9a24a';g.beginPath();g.moveTo(18,-3);g.lineTo(27,-1);g.lineTo(18,-.2);g.closePath();g.fill();
  g.strokeStyle='#8a7a55';g.lineWidth=1.2;g.beginPath();g.moveTo(-12,1);g.lineTo(-31,3);g.stroke();
  g.fillStyle='#34495a';
  g.beginPath();g.moveTo(5,-1);g.quadraticCurveTo(-3,tip*.8-3,-23,tip);g.quadraticCurveTo(-8,tip*.3+4,-8,2);g.closePath();g.fill();
  g.fillStyle='#4a6070';
  g.beginPath();g.moveTo(3,0);g.quadraticCurveTo(-6,-tip*.45+4,-20,-tip*.5+6);g.quadraticCurveTo(-8,3,-6,3);g.closePath();g.fill();
  g.restore();
}
function drawSoftCloud(g,x,y,s,color,alpha){
  g.save();g.translate(x,y);g.scale(s,s);g.globalAlpha=alpha;g.fillStyle=color;
  g.beginPath();g.arc(0,8,17,Math.PI,0);g.arc(18,0,22,Math.PI,0);g.arc(39,8,16,Math.PI,0);g.lineTo(55,16);g.lineTo(-17,16);g.closePath();g.fill();
  g.fillStyle='rgba(120,150,175,.16)';g.beginPath();g.ellipse(19,14,34,4,0,0,Math.PI*2);g.fill();
  g.restore();
}
const sceneLook={
 'Delta al atardecer':{kind:'dusk',tree:'#6a7a3c',trunk:'#4a3526',far:'#d9946e',cloud:'#ffd0a8',sun:'#ff8f4a',sunY:108},
 'Laguna de juncos':{kind:'day',tree:'#3f9a62',trunk:'#7a5a3e',far:'#93cf9d',cloud:'#fffdf5',sun:'#ffd65b',sunY:58},
 'Bosque inundado':{kind:'forest',tree:'#2f5d3e',trunk:'#4b3a2c',far:'#6f8f6c',cloud:'#eef3ea',sun:'#ffe9a0',sunY:48},
 'Estuario nocturno':{kind:'night',tree:'#12304a',trunk:'#0d2234',far:'#21425f',cloud:'#8f9fc6',sun:'#f4f1da',sunY:58},
 'Cascada cristalina':{kind:'falls',tree:'#3e9a86',trunk:'#6a5846',far:'#7fc7b6',cloud:'#fffdf5',sun:'#ffd65b',sunY:58}
};
function drawTree(x,base,s,canopy,trunk,sway){
  context.save();context.translate(x,base);context.scale(s,s);
  context.fillStyle=trunk;context.fillRect(-3,-24,6,26);
  context.fillStyle=canopy;context.beginPath();blob(context,0,-36+sway,19);blob(context,-14,-27+sway*.6,14);blob(context,14,-28+sway*.6,15);context.fill();
  context.fillStyle='rgba(255,255,220,.15)';context.beginPath();blob(context,-5,-43+sway,10);context.fill();
  context.fillStyle='rgba(0,30,40,.12)';context.beginPath();context.ellipse(6,-22,16,8,0,0,Math.PI*2);context.fill();
  context.restore();
}
function drawBackground(){
  const [top,horizon,water,land]=scenePalette(),look=sceneLook[world.scene]||sceneLook['Delta al atardecer'],kind=look.kind;
  const t=world.tick*16.7,night=kind==='night',dusk=kind==='dusk',wind=Math.sin(t*.0011);
  context.clearRect(0,0,world.width,world.height);
  // ---- Sky: gradient, stars, sun/moon with halo, drifting clouds and the shared herons ----
  const sky=context.createLinearGradient(0,0,0,185);sky.addColorStop(0,top);sky.addColorStop(1,horizon);context.fillStyle=sky;context.fillRect(0,0,1000,185);
  if(night){for(let i=0;i<56;i++){const tw=.5+.5*Math.sin(t*.002+i*1.3);context.fillStyle=`rgba(255,247,205,${(.85*tw).toFixed(3)})`;const sz=i%7===0?2.6:1.6;context.fillRect((i*71+9)%990,10+(i*43)%115,sz,sz);}}
  const sx=night?790:820,sy=night?58:look.sunY,sr=night?26:34+(dusk?7:0);
  const halo=context.createRadialGradient(sx,sy,10,sx,sy,125);halo.addColorStop(0,night?'rgba(215,232,255,.42)':'rgba(255,238,172,.55)');halo.addColorStop(1,night?'rgba(215,232,255,0)':'rgba(255,238,172,0)');context.fillStyle=halo;context.fillRect(sx-140,0,280,190);
  context.fillStyle=look.sun;context.beginPath();context.arc(sx,sy,sr,0,Math.PI*2);context.fill();
  if(night){context.fillStyle='rgba(176,184,170,.5)';context.beginPath();blob(context,sx-8,sy-8,5.5);blob(context,sx+10,sy+8,4);blob(context,sx+5,sy-10,3);context.fill();}
  else{context.fillStyle='rgba(255,255,235,.35)';context.beginPath();context.arc(sx-9,sy-9,15,0,Math.PI*2);context.fill();}
  [[105,46,.9,.0065],[635,83,.66,.0045],[340,26,.55,.0085],[905,112,.5,.0055]].forEach(([bx,by,s,sp])=>drawSoftCloud(context,((bx+t*sp)%1260)-130,by,s,look.cloud,night?.45:.94));
  // The same herons that cross the sky of Lost Duck.
  for(let i=0;i<3;i++){const x=((t*(.02+i*.004)+i*390)%1400)-180,y=32+i*28+Math.sin(t*.0008+i*2)*6;drawFlyingHeron(context,x,y,.78+i*.09,t*.0075+i*1.8,night?.55:.8);}
  // ---- Backdrop: cliff / waterfall rock ----
  if(kind==='falls'){
    const rock=context.createLinearGradient(0,40,0,190);rock.addColorStop(0,'#5f8f93');rock.addColorStop(1,'#3d6f78');context.fillStyle=rock;
    context.beginPath();context.moveTo(330,190);context.lineTo(350,92);context.lineTo(392,62);context.lineTo(450,50);context.lineTo(540,46);context.lineTo(610,62);context.lineTo(650,94);context.lineTo(670,190);context.closePath();context.fill();
    context.fillStyle='rgba(255,255,255,.12)';context.beginPath();context.moveTo(392,62);context.lineTo(450,50);context.lineTo(430,190);context.lineTo(372,190);context.closePath();context.fill();
  }
  // ---- Distant ridges, land and trees ----
  context.fillStyle=rgba(rgbOf(look.far),.42);context.beginPath();context.moveTo(0,145);context.bezierCurveTo(130,95,245,105,360,147);context.bezierCurveTo(490,92,630,103,770,147);context.bezierCurveTo(860,105,930,112,1000,142);context.lineTo(1000,190);context.lineTo(0,190);context.closePath();context.fill();
  const far=context.createLinearGradient(0,132,0,205);far.addColorStop(0,rgba(mixRgb(look.far,'#ffffff',.14)));far.addColorStop(.55,land);far.addColorStop(1,'#5d9873');context.fillStyle=far;context.beginPath();context.moveTo(0,135);context.bezierCurveTo(180,105,300,145,470,125);context.bezierCurveTo(660,105,830,140,1000,118);context.lineTo(1000,205);context.lineTo(0,205);context.closePath();context.fill();
  [[40,148,1],[120,142,.74],[215,150,1.05],[300,146,.7],[690,146,.75],[775,150,1],[860,144,.8],[945,149,1.05]].forEach(([x,b,s],i)=>{if(kind==='falls'&&x>330&&x<670)return;if(kind==='forest')return;drawTree(x,b,s,look.tree,look.trunk,Math.sin(t*.0012+i)*1.2+wind*.6);});
  if(kind==='forest'){context.fillStyle='rgba(38,82,52,.78)';for(let x=20;x<1000;x+=76){context.beginPath();blob(context,x,70+(x%3)*7,34);blob(context,x+30,58+(x%5)*3,28);context.fill();}
    context.strokeStyle='rgba(116,160,102,.7)';context.lineWidth=2;for(let x=30;x<1000;x+=46){const len=20+(x*7)%38;context.beginPath();context.moveTo(x,88);context.quadraticCurveTo(x+Math.sin(t*.0014+x)*4,88+len*.5,x+Math.sin(t*.0014+x)*6,88+len);context.stroke();}}
  // ---- One continuous basin: cooler in the distance, deeper blue-green in front ----
  const wg=context.createLinearGradient(0,178,0,560);wg.addColorStop(0,'#a7e8dc');wg.addColorStop(.19,'#69c7c3');wg.addColorStop(.48,water);wg.addColorStop(.78,'#176f87');wg.addColorStop(1,'#104d6a');context.fillStyle=wg;context.fillRect(0,177,1000,383);
  const refl=context.createLinearGradient(0,177,0,255);refl.addColorStop(0,rgba(rgbOf(horizon),.36));refl.addColorStop(1,rgba(rgbOf(horizon),0));context.fillStyle=refl;context.fillRect(0,177,1000,78);
  const depthGlow=context.createRadialGradient(500,205,12,500,355,520);depthGlow.addColorStop(0,'rgba(232,255,242,.34)');depthGlow.addColorStop(.52,'rgba(125,224,208,.12)');depthGlow.addColorStop(1,'rgba(8,63,91,.18)');context.fillStyle=depthGlow;context.fillRect(0,177,1000,383);
  // Sun / moon reflection column.
  const glintA=night?.55:dusk?.85:.45,glintCol=night?'225,238,255':'255,236,170';
  for(let i=0;i<10;i++){const y=186+i*19,w=18+i*7+Math.sin(t*.003+i)*5;context.fillStyle=`rgba(${glintCol},${(glintA*(.5-i*.04)).toFixed(3)})`;context.beginPath();context.ellipse(sx+Math.sin(t*.0018+i*1.2)*6,y,w,2.2+i*.12,0,0,Math.PI*2);context.fill();}
  // Natural bank shelves with a foam line.
  context.fillStyle='rgba(121,177,133,.42)';context.beginPath();context.moveTo(0,178);context.lineTo(88,178);context.bezierCurveTo(63,285,37,430,0,560);context.closePath();context.fill();
  context.beginPath();context.moveTo(1000,178);context.lineTo(912,178);context.bezierCurveTo(937,285,963,430,1000,560);context.closePath();context.fill();
  context.strokeStyle='rgba(240,255,250,.34)';context.lineWidth=3;context.beginPath();context.moveTo(88,178);context.bezierCurveTo(63,285,37,430,0,560);context.moveTo(912,178);context.bezierCurveTo(937,285,963,430,1000,560);context.stroke();
  context.strokeStyle='rgba(229,255,244,.22)';context.lineWidth=3;context.beginPath();context.moveTo(0,180);context.bezierCurveTo(240,171,360,188,510,178);context.bezierCurveTo(710,167,835,184,1000,174);context.stroke();
  // Flooded forest trunks standing in the water.
  if(kind==='forest'){[[96,.9],[238,1.1],[402,.8],[610,1],[768,1.15],[905,.85]].forEach(([x,s],i)=>{context.save();context.translate(x,190);context.scale(s,s);const tg=context.createLinearGradient(-9,0,9,0);tg.addColorStop(0,'#3d2f25');tg.addColorStop(.5,'#6c5440');tg.addColorStop(1,'#3a2c23');context.fillStyle=tg;context.beginPath();context.moveTo(-12,6);context.quadraticCurveTo(-7,-60,-6,-120);context.lineTo(6,-120);context.quadraticCurveTo(7,-60,12,6);context.closePath();context.fill();context.strokeStyle='rgba(236,255,250,.4)';context.lineWidth=1.6;context.beginPath();context.ellipse(0,7,18+Math.sin(t*.003+i)*2,4,0,0,Math.PI*2);context.stroke();context.restore();});}
  // Waterfall streaks, rainbow and mist.
  if(kind==='falls'){
    for(let i=0;i<5;i++){const x=432+i*34,flow=(t*.06+i*23)%60,fg=context.createLinearGradient(0,50,0,330);fg.addColorStop(0,'rgba(240,255,255,.8)');fg.addColorStop(.6,'rgba(205,247,252,.5)');fg.addColorStop(1,'rgba(205,247,252,0)');context.strokeStyle=fg;context.lineWidth=11;context.beginPath();context.moveTo(x,52);context.lineTo(x+(i-2)*2,330);context.stroke();context.strokeStyle='rgba(255,255,255,.55)';context.lineWidth=2;context.beginPath();context.moveTo(x-2,56+flow);context.lineTo(x-2+(i-2),64+flow+20);context.stroke();}
    for(let i=0;i<4;i++){const mx=500+(i-1.5)*55,m=context.createRadialGradient(mx,330,4,mx,330,72);m.addColorStop(0,`rgba(240,255,255,${.3+Math.sin(t*.002+i)*.05})`);m.addColorStop(1,'rgba(240,255,255,0)');context.fillStyle=m;context.fillRect(mx-72,258,144,144);}
    context.fillStyle='rgba(230,255,255,.26)';context.beginPath();context.ellipse(500,330,115,18,0,0,Math.PI*2);context.fill();
    ['255,120,120','255,200,110','255,255,150','140,230,160','130,190,255'].forEach((c,i)=>{context.strokeStyle=`rgba(${c},.12)`;context.lineWidth=5;context.beginPath();context.arc(580,345,160-i*5,Math.PI*1.12,Math.PI*1.88);context.stroke();});
  }
  // Warm sunbeams on the bright scenes.
  if(kind==='day'||kind==='forest'||kind==='falls'){for(let i=0;i<4;i++){const bx=560-i*120+Math.sin(t*.0004+i)*20,rg=context.createLinearGradient(sx,sy,bx,340);rg.addColorStop(0,'rgba(255,248,210,.11)');rg.addColorStop(1,'rgba(255,248,210,0)');context.fillStyle=rg;context.beginPath();context.moveTo(sx-6,sy);context.lineTo(sx+6,sy);context.lineTo(bx+46,340);context.lineTo(bx-46,340);context.closePath();context.fill();}}
  // Wave rows flow from left to right, so the whole basin looks carried by the current.
  for(let row=0;row<9;row++){
    const y=218+row*38,depth=(y-218)/342,span=130+depth*690,phase=world.tick*.012+row*.8,speed=.45+depth*.6;
    const flow=(world.tick*speed+row*117)%1000;
    for(const cx of [flow-1000,flow,flow+1000]){
      context.strokeStyle='rgba(231,255,247,'+(.07+depth*.09)+')';context.lineWidth=1.5+depth;
      context.beginPath();context.moveTo(cx-span/2,y+Math.sin(phase)*3);context.bezierCurveTo(cx-span*.2,y-8,cx+span*.2,y+8,cx+span/2,y+Math.sin(phase+1)*3);context.stroke();
      context.strokeStyle='rgba(10,79,101,'+(.035+depth*.04)+')';context.lineWidth=5+depth*5;
      context.beginPath();context.moveTo(cx-span*.42,y+13);context.quadraticCurveTo(cx,y+18,cx+span*.42,y+13);context.stroke();
    }
  }
  context.fillStyle='rgba(235,255,249,.24)';[[290,247,56,7,-.08],[735,330,74,8,.06],[430,465,82,9,-.04]].forEach(([ex,ey,rx,ry,rot])=>{context.beginPath();context.ellipse(ex,ey,rx,ry,rot,0,Math.PI*2);context.fill();});
  // Mist for the quiet scenes.
  const mistA=night?.13:kind==='forest'?.15:kind==='falls'?.05:dusk?.05:0;
  if(mistA>0){for(let i=0;i<3;i++){const mx=((t*.012*(1+i*.4)+i*380)%1500)-250,my=205+i*55,mg=context.createRadialGradient(mx,my,10,mx,my,260);mg.addColorStop(0,`rgba(236,246,240,${mistA})`);mg.addColorStop(1,'rgba(236,246,240,0)');context.save();context.scale(1,.22);context.fillStyle=mg;context.fillRect(mx-260,(my-260*.22*4.5)/.22,520,520);context.restore();}}
  // Swaying reeds and bobbing lilies.
  const reeds=(x,y,flip=1,s=1)=>{context.save();context.translate(x,y);context.rotate(wind*.045*flip);context.scale(flip*s,s);context.strokeStyle='rgba(47,124,83,.94)';context.lineWidth=4;context.lineCap='round';for(let i=0;i<4;i++){const dx=(i-1.5)*8;context.beginPath();context.moveTo(dx,0);context.quadraticCurveTo(dx-12,-18,dx-8,-43-i%2*9);context.stroke();context.fillStyle='#9b7650';context.beginPath();context.ellipse(dx-8,-45-i%2*9,4,9,-.12,0,Math.PI*2);context.fill();context.fillStyle='rgba(255,230,190,.3)';context.beginPath();context.ellipse(dx-9,-47-i%2*9,1.2,5,-.12,0,Math.PI*2);context.fill();}context.restore();};
  reeds(24,192,1,.9);reeds(976,192,-1,.9);reeds(8,555,1,1.15);reeds(992,555,-1,1.15);reeds(64,200,1,.65);reeds(938,200,-1,.65);
  const lily=(x,y,s=1,ph=0)=>{context.save();context.translate(x,y+Math.sin(t*.0017+ph)*1.4);context.scale(s,s);context.fillStyle='rgba(8,88,89,.18)';context.beginPath();context.ellipse(0,6,25,9,0,0,Math.PI*2);context.fill();context.fillStyle='#287f58';context.beginPath();context.ellipse(0,3,22,12,-.12,0,Math.PI*2);context.fill();context.fillStyle='#50b77b';context.beginPath();context.moveTo(0,0);context.arc(0,0,19,.28,Math.PI*2-.28);context.closePath();context.fill();context.strokeStyle='rgba(27,113,74,.6)';context.lineWidth=1.5;context.beginPath();context.moveTo(0,0);context.lineTo(0,-17);context.stroke();for(let i=0;i<6;i++){const a=i*Math.PI/3;context.fillStyle=i%2?'#ff9db3':'#fff0d6';context.beginPath();context.ellipse(Math.cos(a)*6,Math.sin(a)*6-4,4,8,a,0,Math.PI*2);context.fill();}context.fillStyle='#efbb4e';context.beginPath();context.arc(0,-4,3.5,0,Math.PI*2);context.fill();context.restore();};
  lily(205,245,.62,0);lily(785,295,.72,1.7);lily(420,520,.58,3.1);lily(640,215,.45,4.2);lily(95,330,.5,2.2);
  [[30,340,15],[16,420,21],[988,310,14],[976,462,23]].forEach(([x,y,r],i)=>{context.fillStyle='rgba(8,64,80,.22)';context.beginPath();context.ellipse(x+3,y+r*.55,r*1.2,r*.35,0,0,Math.PI*2);context.fill();const sg=context.createLinearGradient(x-r,y-r,x+r,y+r);sg.addColorStop(0,'#c6c9bd');sg.addColorStop(1,'#7e8a86');context.fillStyle=sg;context.beginPath();context.ellipse(x,y,r,r*.68,0,0,Math.PI*2);context.fill();context.fillStyle='rgba(255,255,255,.3)';context.beginPath();context.ellipse(x-r*.25,y-r*.25,r*.4,r*.18,-.3,0,Math.PI*2);context.fill();context.strokeStyle=`rgba(236,255,250,${.35+Math.sin(t*.003+i)*.12})`;context.lineWidth=1.5;context.beginPath();context.ellipse(x,y+r*.35,r*1.4+Math.sin(t*.002+i)*2,r*.45,0,0,Math.PI*2);context.stroke();});
  if(world.scene==='Laguna de juncos'){context.strokeStyle='#356e4d';context.lineWidth=4;context.lineCap='round';for(let x=24;x<980;x+=48){context.beginPath();context.moveTo(x,180);context.quadraticCurveTo(x+12+wind*3,167,x+10+wind*4,147);context.stroke();}}
  // Foreground shelf, underwater silhouettes and sunlit glints.
  const foreground=context.createLinearGradient(0,360,0,560);foreground.addColorStop(0,'rgba(10,91,111,0)');foreground.addColorStop(.58,'rgba(8,72,96,.12)');foreground.addColorStop(1,'rgba(5,43,69,.34)');context.fillStyle=foreground;context.fillRect(0,360,1000,200);
  for(let i=0;i<6;i++){const x=72+i*174,y=500+(i%2)*27;context.fillStyle='rgba(12,66,75,.18)';context.beginPath();context.ellipse(x,y,35+(i%3)*9,8,Math.sin(i)*.12,0,Math.PI*2);context.fill();context.strokeStyle='rgba(197,244,230,.14)';context.lineWidth=2;context.beginPath();context.ellipse(x+18,y-13,27,4,-.08,0,Math.PI*2);context.stroke();}
  for(let i=0;i<11;i++){const x=(i*97+world.tick*.18)%1000,y=208+(i*31)%260,w=18+(i%4)*9;context.strokeStyle=`rgba(242,255,246,${.12+(i%3)*.035})`;context.lineWidth=1.4;context.beginPath();context.moveTo(x,y);context.quadraticCurveTo(x+w/2,y-2,x+w,y+Math.sin(world.tick/30+i)*2);context.stroke();}
  for(let i=0;i<22;i++){const x=70+(i*137)%860,y=205+(i*83)%330,tw=Math.max(0,Math.sin(t*.003+i*1.9)),sz=2+(y-205)/330*4*tw;if(tw<.15)continue;context.strokeStyle=`rgba(255,255,245,${.5*tw*(night?.6:1)})`;context.lineWidth=1.3;context.beginPath();context.moveTo(x-sz,y);context.lineTo(x+sz,y);context.moveTo(x,y-sz*.7);context.lineTo(x,y+sz*.7);context.stroke();}
  // Fireflies on the night and the flooded forest.
  if(night||kind==='forest'){for(let i=0;i<16;i++){const x=((i*113+Math.sin(t*.0004+i)*34)+1000)%1000,y=190+(i*47)%300+Math.cos(t*.0006+i*1.7)*14,p=.35+.65*Math.pow(Math.sin(t*.003+i*2.1)*.5+.5,2),a=night?1:.7;const fg=context.createRadialGradient(x,y,0,x,y,10);fg.addColorStop(0,`rgba(255,248,170,${.55*p*a})`);fg.addColorStop(1,'rgba(255,248,170,0)');context.fillStyle=fg;context.fillRect(x-10,y-10,20,20);context.fillStyle=`rgba(255,255,220,${.95*p*a})`;context.beginPath();context.arc(x,y,1.7,0,Math.PI*2);context.fill();}}
  if(night){context.fillStyle='rgba(8,20,60,.18)';context.fillRect(0,0,1000,560);}
  const vg=context.createRadialGradient(500,300,260,500,300,640);vg.addColorStop(0,'rgba(0,20,40,0)');vg.addColorStop(1,`rgba(0,20,40,${night?.28:.16})`);context.fillStyle=vg;context.fillRect(0,0,1000,560);
}
function drawDam(){
 context.save();context.strokeStyle='#75523a';context.lineWidth=18;context.lineCap='round';context.beginPath();context.moveTo(dam.x,210);context.lineTo(dam.x,540);context.stroke();
 context.strokeStyle='#bd8a58';context.lineWidth=5;context.beginPath();context.moveTo(dam.x-7,215);context.lineTo(dam.x-7,535);context.stroke();
 for(let y=230;y<=525;y+=30){context.fillStyle='#d3a06a';context.fillRect(dam.x-13,y-4,26,8);}
 context.fillStyle='#fff9ed';context.font='800 14px Nunito';context.textAlign='center';context.fillText(`REPRESA ${Math.ceil(dam.health)}%`,dam.x+60,198);context.restore();
}
function drawHome(){[0,1].forEach(lane=>{const y=laneY(lane),scale=depthScale(lane),t=world.tick*16.7;context.save();context.translate(home.x,y);context.scale(scale,scale);
  context.fillStyle='rgba(8,64,80,.22)';context.beginPath();context.ellipse(0,19,50,8,0,0,Math.PI*2);context.fill();
  context.strokeStyle='rgba(236,255,250,.4)';context.lineWidth=1.6;context.beginPath();context.ellipse(0,19,52+Math.sin(t*.003+lane)*2,9,0,0,Math.PI*2);context.stroke();
  const mound=context.createLinearGradient(0,-34,0,20);mound.addColorStop(0,'#98704b');mound.addColorStop(1,'#4d3626');context.fillStyle=mound;context.beginPath();context.ellipse(0,8,46,34,0,Math.PI,Math.PI*2);context.closePath();context.fill();
  context.fillStyle='#4f3a2a';context.beginPath();context.ellipse(0,-3,30,23,0,0,Math.PI*2);context.fill();
  const inner=context.createRadialGradient(0,-1,2,0,-3,17);inner.addColorStop(0,'#2b4a47');inner.addColorStop(1,'#10252a');context.fillStyle=inner;context.beginPath();context.ellipse(0,-3,17,13,0,0,Math.PI*2);context.fill();
  const glow=context.createRadialGradient(0,-2,1,0,-2,12);glow.addColorStop(0,`rgba(255,220,140,${(.34+Math.sin(t*.004+lane)*.08).toFixed(3)})`);glow.addColorStop(1,'rgba(255,220,140,0)');context.fillStyle=glow;context.beginPath();context.ellipse(0,-2,15,11,0,0,Math.PI*2);context.fill();
  context.strokeStyle='#4f9a62';context.lineWidth=2.4;context.lineCap='round';for(let i=-4;i<=4;i++){const bx=i*8,by=-22+Math.abs(i)*3.6;context.beginPath();context.moveTo(bx,by);context.quadraticCurveTo(bx+i*.8,by-9,bx+i*1.3,by-13);context.stroke();}
  context.fillStyle='#b9b5a6';context.beginPath();context.ellipse(-30,12,7,4.5,.2,0,Math.PI*2);context.ellipse(32,13,6,4,-.2,0,Math.PI*2);context.fill();context.fillStyle='rgba(255,255,255,.3)';context.beginPath();context.ellipse(-32,10.5,3,1.5,0,0,Math.PI*2);context.fill();
  context.restore();});context.fillStyle='#fff9ed';context.textAlign='center';context.font='bold 16px Nunito';context.fillText('MADRIGUERA',home.x,205);}
function drawTrash(i){const scale=depthScale(i.lane);context.save();context.translate(i.x,i.y);context.scale(scale,scale);context.fillStyle='rgba(8,64,80,.18)';context.beginPath();context.ellipse(0,15,14,4,0,0,Math.PI*2);context.fill();if(i.type==='can'){const cg=context.createLinearGradient(-9,0,9,0);cg.addColorStop(0,'#d9d6c8');cg.addColorStop(.4,'#fffdf2');cg.addColorStop(1,'#bdb9a8');context.fillStyle=cg;context.fillRect(-9,-13,18,26);context.fillStyle='#f66d57';context.fillRect(-10,-12,20,5);context.fillStyle='#c9ccc6';context.fillRect(-9,-14,18,2.5);context.fillStyle='rgba(255,255,255,.55)';context.fillRect(-5,-6,2.4,16);}if(i.type==='bottle'){const bg=context.createLinearGradient(-8,0,8,0);bg.addColorStop(0,'#aee0cf');bg.addColorStop(.45,'#e6f9f1');bg.addColorStop(1,'#92c9b8');context.fillStyle=bg;context.fillRect(-8,-10,16,24);context.fillRect(-4,-17,8,8);context.fillStyle='#4f8fd0';context.fillRect(-4.5,-19,9,3);context.fillStyle='rgba(255,255,255,.6)';context.fillRect(-5,-7,2.2,18);}if(i.type==='bag'||i.type==='plastic'){const pg=context.createRadialGradient(-5,-6,2,0,0,16);pg.addColorStop(0,'#b79ba9');pg.addColorStop(1,'#6e566a');context.fillStyle=pg;context.beginPath();context.arc(0,0,15,0,Math.PI*2);context.fill();context.strokeStyle='rgba(255,255,255,.35)';context.lineWidth=1.4;context.beginPath();context.moveTo(-7,-3);context.quadraticCurveTo(0,-9,7,-3);context.moveTo(-8,4);context.quadraticCurveTo(0,10,8,4);context.stroke();}context.restore();}
function drawShell(i){const scale=depthScale(i.lane),tw=Math.max(0,Math.sin(world.tick*.06+i.x));context.save();context.translate(i.x,i.y);context.scale(scale,scale);context.fillStyle='rgba(8,64,80,.18)';context.beginPath();context.ellipse(0,5,14,4,0,0,Math.PI*2);context.fill();const sg=context.createLinearGradient(-13,-12,13,4);sg.addColorStop(0,'#fff4d6');sg.addColorStop(.55,'#ffd9a8');sg.addColorStop(1,'#f0a77d');context.fillStyle=sg;context.beginPath();context.arc(0,2,13,Math.PI,0);context.closePath();context.fill();context.strokeStyle='#d98a5f';context.lineWidth=1.8;context.lineCap='round';for(let x=-8;x<=8;x+=8){context.beginPath();context.moveTo(0,1);context.lineTo(x,-10);context.stroke();}context.fillStyle='rgba(255,255,255,.55)';context.beginPath();context.ellipse(-5,-6,3.5,1.7,-.6,0,Math.PI*2);context.fill();if(tw>.2){context.strokeStyle=`rgba(255,255,240,${.8*tw})`;context.lineWidth=1.4;const q=4+tw*3;context.beginPath();context.moveTo(10-q,-11);context.lineTo(10+q,-11);context.moveTo(10,-11-q);context.lineTo(10,-11+q);context.stroke();}context.restore();}
function drawEnemy(i){
  const scale=depthScale(i.lane);context.save();context.translate(i.x,i.y);context.scale(scale,scale);const bob=Math.sin(world.tick/12+i.wave)*3;
  if(i.kind==='gull'){
    // The shared heron (same bird as Lost Duck). It floats on its lane: its Y never changes, it only faces where it moves.
    if(i.direction<0)context.scale(-1,1);context.scale(.85,.85);drawHeron(context,world.tick*16.7);
  }else if(i.kind==='crab'){
    context.strokeStyle='#b84c47';context.lineWidth=4;context.lineCap='round';for(let side of [-1,1]){for(let n=0;n<3;n++){const x=side*(7+n*6);context.beginPath();context.moveTo(x,8);context.lineTo(x+side*(10+n*3),17);context.stroke();}context.beginPath();context.moveTo(side*14,-5);context.quadraticCurveTo(side*25,-20,side*31,-23);context.stroke();context.fillStyle='#f47b62';context.beginPath();context.arc(side*32,-24,7,0,Math.PI*2);context.fill();}
    const shell=context.createLinearGradient(-15,-14,15,18);shell.addColorStop(0,'#ffb47e');shell.addColorStop(.55,'#ed6d58');shell.addColorStop(1,'#b94e4c');context.fillStyle=shell;context.beginPath();context.ellipse(0,2,22,15,0,0,Math.PI*2);context.fill();
    context.fillStyle='#fff';context.beginPath();context.arc(-7,-12,4,0,Math.PI*2);context.arc(7,-12,4,0,Math.PI*2);context.fill();context.fillStyle='#283745';context.beginPath();context.arc(-7,-12,1.8,0,Math.PI*2);context.arc(7,-12,1.8,0,Math.PI*2);context.fill();
  }else if(i.kind==='eel'){
    // Snake: a banded body that ripples and tapers toward the tail, a head facing its direction of travel and a flicking forked tongue.
    if(i.direction<0)context.scale(-1,1);
    const pts=[];for(let n=0;n<=20;n++){const u=n/20;pts.push([-34+u*58,Math.sin(world.tick*.12+i.wave-u*6)*(2+u*5),u]);}
    context.lineCap='round';context.lineJoin='round';
    context.strokeStyle='rgba(17,60,65,.18)';context.lineWidth=15;context.beginPath();pts.forEach(([x,y],n)=>n?context.lineTo(x,y+2.5):context.moveTo(x,y+2.5));context.stroke();
    for(let n=1;n<pts.length;n++){const [ax,ay,au]=pts[n-1],[bx,by]=pts[n];context.strokeStyle=(n%4===0)?'#e5cf5a':(n%2?'#3b8c63':'#2f7454');context.lineWidth=3+au*9;context.beginPath();context.moveTo(ax,ay);context.lineTo(bx,by);context.stroke();}
    const [hx,hy]=pts[pts.length-1];
    context.fillStyle='#2f7454';context.beginPath();context.ellipse(hx+3,hy,9,7.5,0,0,Math.PI*2);context.fill();
    context.fillStyle='#e5cf5a';context.beginPath();context.arc(hx+5,hy-3.5,3,0,Math.PI*2);context.fill();
    context.fillStyle='#1d2a2a';context.beginPath();context.ellipse(hx+6,hy-3.5,.9,2.4,0,0,Math.PI*2);context.fill();
    if(Math.sin(world.tick*.2+i.wave)>.55){context.strokeStyle='#e0455a';context.lineWidth=1.6;context.beginPath();context.moveTo(hx+11,hy);context.lineTo(hx+19,hy);context.moveTo(hx+19,hy);context.lineTo(hx+23,hy-3);context.moveTo(hx+19,hy);context.lineTo(hx+23,hy+3);context.stroke();}
  }else if(i.kind==='jellyfish'){
    const jg=context.createRadialGradient(0,-2,2,0,-2,34);jg.addColorStop(0,'rgba(255,190,235,.34)');jg.addColorStop(1,'rgba(255,190,235,0)');context.fillStyle=jg;context.fillRect(-34,-36,68,72);
    const g=context.createLinearGradient(0,-22,0,20);g.addColorStop(0,'rgba(255,209,235,.94)');g.addColorStop(1,'rgba(166,111,187,.72)');context.fillStyle=g;context.beginPath();context.arc(0,-4,18,Math.PI,0);context.quadraticCurveTo(19,13,10,7);context.quadraticCurveTo(0,17,-8,7);context.quadraticCurveTo(-18,14,-18,-4);context.fill();
    context.strokeStyle='rgba(205,151,213,.92)';context.lineWidth=3;for(let x=-11;x<=11;x+=7){context.beginPath();context.moveTo(x,2);context.bezierCurveTo(x-5,12+bob,x+5,14-bob,x,22);context.stroke();}
    context.fillStyle='rgba(255,255,255,.72)';context.beginPath();context.ellipse(-7,-11,4,7,-.4,0,Math.PI*2);context.fill();
  }else if(i.kind==='beaver'){
    const fur=context.createLinearGradient(-15,-15,20,18);fur.addColorStop(0,'#a77a57');fur.addColorStop(.6,'#79533f');fur.addColorStop(1,'#4a382f');context.fillStyle=fur;context.beginPath();context.ellipse(0,1,26,16,-.05,0,Math.PI*2);context.fill();
    context.fillStyle='#70432f';context.beginPath();context.ellipse(-24,8,14,8,-.15,0,Math.PI*2);context.fill();context.strokeStyle='#d5aa7b';context.lineWidth=1.5;for(let j=-1;j<=1;j++){context.beginPath();context.moveTo(-30+j*4,3);context.lineTo(-24+j*4,12);context.stroke();}
    context.fillStyle='#eac79e';context.beginPath();context.ellipse(19,-5,10,8,0,0,Math.PI*2);context.fill();context.fillStyle='#26333b';context.beginPath();context.arc(19,-13,2.3,0,Math.PI*2);context.fill();context.fillStyle='#fff';context.beginPath();context.arc(20,-14,1,0,Math.PI*2);context.fill();
  }else{
    context.rotate(.25);const g=context.createLinearGradient(0,-10,0,11);g.addColorStop(0,'#b88a5a');g.addColorStop(1,'#5d3f2d');context.strokeStyle=g;context.lineWidth=18;context.lineCap='round';context.beginPath();context.moveTo(-28,0);context.quadraticCurveTo(0,-6,28,0);context.stroke();context.strokeStyle='rgba(255,226,176,.36)';context.lineWidth=2;context.beginPath();context.moveTo(-20,-5);context.lineTo(20,-5);context.stroke();
  }
  context.restore();
}
function drawBonus(i){const scale=depthScale(i.lane);context.save();context.translate(i.x,i.y);context.scale(scale,scale);context.fillStyle=i.kind==='branch'?'#745038':'#f66d57';context.beginPath();context.arc(0,0,16,0,Math.PI*2);context.fill();context.fillStyle='#fff9ed';context.font='bold 20px sans-serif';context.fillText(i.kind==='branch'?'➕':'♥',-10,7);context.restore();}
function drawOtter(){
  const x=player.x,scale=depthScale(player.lane),y=laneY(player.lane);context.save();context.translate(x,y);context.scale(-scale*.84,scale*.84);
  if(player.invincible>0&&Math.floor(player.invincible/5)%2)context.globalAlpha=.48;
  const swim=(world.tick*.016)%1;context.strokeStyle='rgba(236,255,250,'+(.34*(1-swim)).toFixed(3)+')';context.lineWidth=2;context.beginPath();context.ellipse(0,21,66+swim*24,10+swim*4,0,0,Math.PI*2);context.stroke();context.fillStyle='rgba(255,236,200,.09)';context.beginPath();context.ellipse(0,38,46,6,0,0,Math.PI*2);context.fill();context.fillStyle='rgba(5,55,74,.26)';context.beginPath();context.ellipse(2,20,58,10,0,0,Math.PI*2);context.fill();context.translate(0,Math.sin(world.tick*.07)*1.6);
  context.strokeStyle='rgba(222,255,245,.58)';context.lineWidth=2.5;context.beginPath();context.ellipse(0,19,68,11,.02,.08,Math.PI-.08);context.stroke();
  context.strokeStyle='rgba(236,255,248,.36)';context.lineWidth=2;context.beginPath();context.moveTo(-65,25);context.quadraticCurveTo(-38,18,-17,25);context.moveTo(25,25);context.quadraticCurveTo(48,18,69,24);context.stroke();
  const fur=context.createLinearGradient(-37,-52,35,30);fur.addColorStop(0,'#bd936f');fur.addColorStop(.38,'#9a704f');fur.addColorStop(.78,'#76513c');fur.addColorStop(1,'#50382e');
  const cream=context.createLinearGradient(-34,-8,5,21);cream.addColorStop(0,'#f7e6d1');cream.addColorStop(1,'#d9b996');
  context.fillStyle=fur;context.beginPath();context.moveTo(34,0);context.bezierCurveTo(54,-14,83,-10,84,3);context.bezierCurveTo(79,17,52,23,32,14);context.closePath();context.fill();
  context.strokeStyle='rgba(255,226,194,.24)';context.lineWidth=3;context.beginPath();context.moveTo(53,1);context.quadraticCurveTo(68,-4,77,2);context.stroke();
  context.fillStyle=fur;context.beginPath();context.ellipse(8,-4,46,26,-.06,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(255,230,205,.18)';context.beginPath();context.ellipse(0,-17,27,8,-.1,Math.PI,Math.PI*2);context.fill();
  context.fillStyle=cream;context.beginPath();context.ellipse(-2,7,28,16,-.02,0,Math.PI*2);context.fill();
  context.fillStyle='#80583f';context.beginPath();context.ellipse(19,12,13,7,-.25,0,Math.PI*2);context.ellipse(-13,13,12,7,.25,0,Math.PI*2);context.fill();
  context.fillStyle='#bd8d69';context.beginPath();context.ellipse(-20,11,8,4,.2,0,Math.PI*2);context.ellipse(25,10,8,4,-.2,0,Math.PI*2);context.fill();
  context.fillStyle='#80583f';context.beginPath();context.ellipse(-43,-39,12,15,-.18,0,Math.PI*2);context.ellipse(5,-42,12,15,.18,0,Math.PI*2);context.fill();
  context.fillStyle='#dca88d';context.beginPath();context.ellipse(-43,-39,6,9,-.18,0,Math.PI*2);context.ellipse(5,-42,6,9,.18,0,Math.PI*2);context.fill();
  context.fillStyle=fur;context.beginPath();context.ellipse(-20,-27,30,29,-.05,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(255,238,217,.23)';context.beginPath();context.ellipse(-29,-44,12,7,-.4,0,Math.PI*2);context.fill();
  context.fillStyle='#2b3035';context.beginPath();context.ellipse(-41,-31,3.4,4.7,-.1,0,Math.PI*2);context.ellipse(-17,-32,3.4,4.7,.1,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(255,255,255,.92)';context.beginPath();context.arc(-42,-33,1.2,0,Math.PI*2);context.arc(-18,-34,1.2,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(220,151,130,.35)';context.beginPath();context.ellipse(-48,-19,6,3.5,0,0,Math.PI*2);context.ellipse(-10,-20,6,3.5,0,0,Math.PI*2);context.fill();
  context.fillStyle=cream;context.beginPath();context.ellipse(-37,-12,18,12,-.12,0,Math.PI*2);context.ellipse(-18,-12,17,12,.12,0,Math.PI*2);context.fill();
  context.fillStyle='#332c2a';context.beginPath();context.ellipse(-29,-18,5.2,4,0,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(255,255,255,.62)';context.beginPath();context.ellipse(-31,-20,1.8,1,0,0,Math.PI*2);context.fill();
  context.strokeStyle='#644333';context.lineWidth=2;context.lineCap='round';context.beginPath();context.moveTo(-29,-14);context.quadraticCurveTo(-30,-5,-38,-5);context.moveTo(-29,-14);context.quadraticCurveTo(-24,-5,-18,-7);context.stroke();
  context.fillStyle='rgba(102,66,48,.48)';for(const p of [[-49,-11],[-45,-7],[-12,-11],[-9,-7]]){context.beginPath();context.arc(p[0],p[1],1.1,0,Math.PI*2);context.fill();}
  context.fillStyle='#8a6044';context.beginPath();context.ellipse(-5,15,13,7,-.15,0,Math.PI*2);context.ellipse(20,15,13,7,.15,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(246,220,190,.7)';context.beginPath();context.ellipse(-8,14,5,2.3,-.15,0,Math.PI*2);context.ellipse(17,14,5,2.3,.15,0,Math.PI*2);context.fill();
  context.strokeStyle='rgba(221,255,246,.5)';context.lineWidth=2;context.beginPath();context.moveTo(-48,18);context.quadraticCurveTo(-24,23,0,19);context.moveTo(12,20);context.quadraticCurveTo(39,24,54,18);context.stroke();
  // Whiskers, head tuft, cheek fluff and a few droplets add life to the baby otter.
  context.strokeStyle='rgba(255,246,230,.8)';context.lineWidth=1.3;context.lineCap='round';context.beginPath();context.moveTo(-44,-12);context.lineTo(-62,-16);context.moveTo(-44,-9);context.lineTo(-61,-7);context.moveTo(-14,-12);context.lineTo(2,-16);context.moveTo(-14,-9);context.lineTo(3,-7);context.stroke();
  context.fillStyle=fur;context.beginPath();context.moveTo(-30,-54);context.quadraticCurveTo(-27,-66,-20,-58);context.quadraticCurveTo(-17,-67,-11,-57);context.quadraticCurveTo(-18,-55,-30,-54);context.fill();
  context.fillStyle='rgba(255,255,255,.7)';context.beginPath();context.arc(-39.5,-35.2,.9,0,Math.PI*2);context.arc(-15.5,-36.2,.9,0,Math.PI*2);context.fill();
  context.fillStyle='rgba(225,250,255,.75)';for(let d=0;d<4;d++){const ph=(world.tick*.03+d*.27)%1;context.beginPath();context.arc(-45+d*21,-50-ph*14,1.6*(1-ph),0,Math.PI*2);context.fill();}
  // Fine fur strokes and layered highlights tie the in-game otter to the Hero illustration.
  context.strokeStyle='rgba(255,230,205,.34)';context.lineWidth=1.5;context.lineCap='round';context.beginPath();for(let k=0;k<9;k++){const x=-39+k*8;context.moveTo(x,-24+Math.sin(k*.8)*2);context.quadraticCurveTo(x+3,-31+Math.sin(k)*2,x+7,-27+Math.sin(k*.7)*2);}context.stroke();
  context.strokeStyle='rgba(255,247,229,.48)';context.lineWidth=2;context.beginPath();context.arc(-20,-27,25,3.8,5.5);context.stroke();
  context.fillStyle='rgba(255,255,255,.2)';context.beginPath();context.ellipse(1,-16,20,4,-.12,0,Math.PI*2);context.fill();
  context.save();context.scale(-1,1);context.textAlign='center';context.textBaseline='bottom';context.font='800 17px Nunito';context.lineWidth=4;context.strokeStyle='#fff9ed';context.strokeText(world.otterName,0,-player.radius-60);context.fillStyle='#163e43';context.fillText(world.otterName,0,-player.radius-60);context.restore();
  if(player.shield>0){context.strokeStyle='rgba(255,232,142,.9)';context.lineWidth=4;context.beginPath();context.arc(0,-8,62,0,Math.PI*2);context.stroke();context.strokeStyle='rgba(227,255,252,.65)';context.lineWidth=2;context.beginPath();context.arc(0,-8,68,0,Math.PI*2);context.stroke();}
  context.restore();
}
function changePlayerLane(direction){if(!player||!world.playing||world.paused)return false;const current=normalizeLane(player.lane);const next=Math.max(0,Math.min(LANE_BASELINES.length-1,current+Math.sign(direction)));if(next===current)return false;player.lane=next;player.scale=depthScale(next);player.y=laneY(next);hud.message.textContent=next===0?'Carril superior · profundidad lejana.':'Carril inferior · profundidad cercana.';sound.play([[440,0,.06],[587,.06,.09]],'sine','effects',.55);return true;}

function movePlayer(){const speed=difficultyConfig().playerSpeed*(player.shield>0?1.08:1);if(world.keys.ArrowLeft)player.x-=speed;if(world.keys.ArrowRight)player.x+=speed;player.x=Math.max(105,Math.min(925,player.x));player.y=laneY(player.lane);}
function hit(message){if(player.invincible>0||player.shield>0)return;player.health--;player.invincible=80;sound.play([[180,0,.17],[130,.1,.22]], 'sawtooth');updateHud(message);if(!player.health)endGame(`${world.otterName} necesita descansar. Usá Reiniciar para intentarlo de nuevo.`);}
function endGame(message){if(!world.playing)return;world.playing=false;sound.stopMusic();const statsKey='otter-rescue-stats';let stats={games:0,trash:0,shells:0};try{stats={...stats,...JSON.parse(localStorage.getItem(statsKey)||'{}')};}catch{}stats.games++;stats.trash+=player.collected;stats.shells+=player.shells;localStorage.setItem(statsKey,JSON.stringify(stats));const best=Math.max(highScore(),player.score);localStorage.setItem('otter-rescue-high-score',best);updateBest(best);updateHud(message);}
function finishMission(){const bonus=player.shells===shells.length?100:0;player.score+=bonus;sound.play([[523,0,.12],[659,.13,.12],[784,.26,.28]], 'triangle');hud.goal.textContent=bonus?'¡Colección completa! +100 puntos':'Volvé a explorar para encontrar las conchas';endGame(`¡Misión cumplida! ${bonus?'¡Bonus de exploradora!':`${world.otterName} volvió con su familia.`} 🦦`);}
function updateExplore(){
  const level=1+Math.floor(world.tick/720);
  if(level>world.level){world.level=level;if(!isFreeExplore())enemies.push(roamingEnemy(enemies.length+level));sound.play([[330,0,.14],[440,.12,.16]], 'triangle');updateHud(`¡El humedal cambia! Nivel de desafío ${level}.`);}
  currents.forEach(c=>{if(c.lane===player.lane&&Math.abs(player.x-c.x)<c.radius*depthScale(c.lane)){player.x+=c.dx;}});
  trash.forEach(i=>{if(!i.taken&&i.lane===player.lane&&Math.abs(player.x-i.x)<(player.radius+i.radius)*depthScale(player.lane)){i.taken=true;player.collected++;player.score+=20;sound.play([[294,0,.09],[392,.08,.13]], 'sine');updateHud('¡Residuo rescatado! +20 puntos');}});
  shells.forEach(i=>{if(!i.taken&&i.lane===player.lane&&Math.abs(player.x-i.x)<(player.radius+i.radius)*depthScale(player.lane)){i.taken=true;player.shells++;player.score+=15;sound.play([[659,0,.1],[880,.09,.16]], 'triangle');updateHud('¡Concha encontrada! +15 puntos');}});
  enemies.forEach(i=>{i.y=laneY(i.lane);if(i.kind==='gull'){i.x+=Math.sin((world.tick+i.wave)/42)*.34;i.y=laneY(i.lane);}else{i.x+=Math.sin((world.tick+i.wave)/34)*.45;}if(i.lane===player.lane&&Math.abs(player.x-i.x)<collisionRadius(player,i)+12)hit(i.kind==='gull'?'¡La gaviota te cerró el paso desde el agua!':'¡Un invasor te bloqueó el paso!');});
  const allTrash=player.collected===trash.length,allShells=player.shells===shells.length;
  const reachedHome=player.x>=home.x-player.radius-24;
  if(world.mode==='En equipo'&&allTrash&&reachedHome)finishMission();
  if(world.mode==='Rescate de fauna'&&allTrash&&allShells&&reachedHome)finishMission();
}
function updateDefence(){
  spawnDefence();
  enemies.forEach(i=>{
    i.x-=i.speed;i.y=laneY(i.lane);
    if(i.lane===player.lane&&Math.abs(player.x-i.x)<collisionRadius(player,i)+12){i.x=-100;player.score+=12;dam.branches++;sound.play([[440,0,.1],[587,.1,.14]],'square');updateHud('¡Atajaste una amenaza! +12 puntos');}
    if(i.x>-50&&i.x<dam.x+24){i.x=-100;dam.health-=i.kind==='beaver'?18:11;sound.play([[160,0,.2]],'sawtooth');updateHud('¡La represa recibió un golpe!');}
  });
  bonuses.forEach(i=>{
    i.x-=i.speed;
    if(i.lane===player.lane&&Math.abs(player.x-i.x)<collisionRadius(player,i)+12){i.x=-100;if(i.kind==='branch'){dam.branches++;dam.health=Math.min(100,dam.health+12);player.score+=18;sound.play([[392,0,.1],[523,.1,.14]],'triangle');updateHud('¡Rama entregada! Represa reparada.');}else{player.health=Math.min(3,player.health+1);player.shield=220;sound.play([[523,0,.1],[659,.1,.16]],'sine');updateHud('¡Corazón de río! Escudo temporal.');}}
  });
  enemies=enemies.filter(i=>i.x>-60&&i.x<1080);bonuses=bonuses.filter(i=>i.x>-60&&i.x<1080);
  if(dam.health<=0)endGame('La represa cedió. Reuní ramas y atajá las amenazas antes de que lleguen al dique.');
}
function update(){if(!world.playing||world.paused)return;world.tick++;movePlayer();isDefence()?updateDefence():updateExplore();if(world.mode==='Contrarreloj'){const seconds=Math.max(0,90-Math.floor(world.tick/60));if(world.tick%30===0)hud.message.textContent=`Contrarreloj: ${seconds} s · residuos ${player.collected}/${trash.length} · conchas ${player.shells}/${shells.length}`;if(world.tick>=5400)endGame(`¡Tiempo! ${player.collected} residuos y ${player.shells} conchas reunidas.`);}if(player.invincible>0)player.invincible--;if(player.shield>0)player.shield--;}
function drawLanes(){
  const active=player?player.lane:-1;
  LANE_BASELINES.forEach((_,lane)=>{
    const s=depthScale(lane),y=laneY(lane),half=17*s;
    context.save();
    context.fillStyle=lane===active?'rgba(255,255,240,.16)':'rgba(255,255,240,.07)';
    context.fillRect(0,y-half,1000,half*2);
    context.setLineDash([16,12]);context.strokeStyle='rgba(240,255,250,.5)';context.lineWidth=2;
    context.beginPath();context.moveTo(0,y-half);context.lineTo(1000,y-half);context.moveTo(0,y+half);context.lineTo(1000,y+half);context.stroke();
    context.setLineDash([]);
    context.fillStyle='rgba(255,250,235,.9)';context.font='800 13px Nunito';context.textAlign='left';
    context.fillText(lane===0?'CARRIL SUPERIOR · LEJOS':'CARRIL INFERIOR · CERCA',14,y-half-5);
    context.restore();
  });
}
function render(){drawBackground();drawLanes();if(isDefence())drawDam();else drawHome();for(let lane=0;lane<2;lane++){if(!isDefence()){trash.filter(i=>!i.taken&&i.lane===lane).forEach(drawTrash);shells.filter(i=>!i.taken&&i.lane===lane).forEach(drawShell);}bonuses.filter(i=>i.lane===lane).forEach(drawBonus);enemies.filter(i=>i.lane===lane).forEach(drawEnemy);}drawOtter();}
function loop(){render();update();animation=requestAnimationFrame(loop);} function beginGame(){sound.unlock();sound.play([[392,0,.1],[523,.1,.16]], 'triangle');cancelAnimationFrame(animation);resetGame();sound.sync();loop();}
function togglePause(){if(!world.playing)return;world.paused=!world.paused;sound.sync();sound.play(world.paused?[[330,0,.12]]:[[440,0,.12]], 'sine');pauseButton.textContent=world.paused?'▶':'Ⅱ';pauseButton.setAttribute('aria-label',world.paused?'Reanudar partida':'Pausar partida');pauseButton.setAttribute('aria-pressed',String(world.paused));hud.message.textContent=world.paused?'Partida pausada.':'¡Seguimos!';}
function clearMovement(){['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].forEach(k=>world.keys[k]=false);}
const homeView = $('#inicio');
const gameView = $('#game-view');
const playSection = $('.play-section');
function setGameView(active, pushHistory = true){
  homeView.hidden = active;
  playSection.hidden = active;
  gameView.hidden = !active;
  document.body.classList.toggle('game-view-active', active);
  const target = active ? '#partida' : '#inicio';
  if(pushHistory && location.hash !== target) history.pushState({screen:active?'game':'home'}, '', target);
  if(active) window.scrollTo({top:0,behavior:'auto'});
}
function returnHomeView(){
  if(modal.open) modal.close();
  if(readyModal.open) readyModal.close();
  world.playing = false;
  world.paused = false;
  cancelAnimationFrame(animation);
  clearMovement();
  sound.stopMusic();
  if(location.hash === '#partida' && history.state?.screen === 'game') history.back();
  else {
    setGameView(false, false);
    history.replaceState({screen:'home'}, '', `${location.pathname}${location.search}#inicio`);
  }
}
window.addEventListener('popstate', () => {
  const active = location.hash === '#partida';
  setGameView(active, false);
  if(!active){
    if(modal.open) modal.close();
    if(readyModal.open) readyModal.close();
    world.playing = false;
    world.paused = false;
    cancelAnimationFrame(animation);
    clearMovement();
    sound.stopMusic();
  }
});
if(location.hash === '#partida') setGameView(true, false);
document.querySelectorAll('[data-open-modal]').forEach(b=>b.addEventListener('click',()=>{world.playing=false;world.paused=false;cancelAnimationFrame(animation);clearMovement();sound.stopMusic();setGameView(true);modal.showModal?.();}));
$('[data-close-modal]').addEventListener('click',()=>{modal.close();returnHomeView();});
modal.addEventListener('click',e=>{if(e.target===modal){modal.close();returnHomeView();}});
document.querySelectorAll('[data-home-view]').forEach(b=>b.addEventListener('click',e=>{if(gameView.hidden)return;e.preventDefault();returnHomeView();}));
window.addEventListener('keydown',e=>{const code=e.code||e.key;const k=code.startsWith('Arrow')?code:(e.key.length===1?e.key.toLowerCase():e.key);if(k==='p'&&!e.repeat){togglePause();e.preventDefault();return;}if((code==='ArrowUp'||e.key==='ArrowUp')&&!e.repeat){changePlayerLane(-1);e.preventDefault();return;}if((code==='ArrowDown'||e.key==='ArrowDown')&&!e.repeat){changePlayerLane(1);e.preventDefault();return;}if(['ArrowLeft','ArrowRight'].includes(k)){world.keys[k]=true;e.preventDefault();}});window.addEventListener('keyup',e=>{if(['ArrowLeft','ArrowRight'].includes(e.code||e.key))world.keys[e.code||e.key]=false;});window.addEventListener('blur',clearMovement);

pauseButton.addEventListener('click',togglePause);$('#restart-game').addEventListener('click',beginGame);$('#start-game').addEventListener('click',()=>{readyModal.close();beginGame();});gameForm.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(gameForm);world.otterName=String(f.get('otterName')||'').trim()||'Nala';localStorage.setItem('otter-rescue-name',world.otterName);otterNameInput.value=world.otterName;$('#game-title').textContent=`Guiá a ${world.otterName} a casa`;$('#ready-title').textContent=`${world.otterName}, ¡a jugar!`;world.mode=f.get('mode');world.difficulty=f.get('difficulty');world.scene=f.get('scene');const modeDescriptions={'En equipo':'Coordiná la limpieza y regresá a casa.','Exploración libre':'Sin amenazas ni presión: recorré los dos carriles a tu ritmo.','Defensa de represa':'Interceptá las amenazas y reuní ramas para mantener la represa en pie.','Contrarreloj':'Tenés 90 segundos para reunir la mayor cantidad de residuos y conchas.','Rescate de fauna':'Reuní todos los residuos y las cinco conchas antes de regresar a casa.'};hud.summary.textContent=`${world.otterName} · ${world.mode} · ${world.scene} · Dificultad: ${world.difficulty}. ${modeDescriptions[world.mode]}`;$('#ready-mode-description').textContent=`${modeDescriptions[world.mode]} Escenario: ${world.scene}. Dificultad: ${world.difficulty}.`;game.hidden=false;modal.close();game.focus({preventScroll:true});resetGame();render();readyModal.showModal?.();});updateBest();
soundToggle.addEventListener('click',()=>{sound.enabled=!sound.enabled;localStorage.setItem('otter-rescue-sound-enabled',sound.enabled);if(sound.enabled){sound.unlock();sound.play([[523,0,.1],[659,.1,.14]], 'triangle');}updateSoundControls();});
soundVolume.addEventListener('input',()=>{sound.volume=Number(soundVolume.value);localStorage.setItem('otter-rescue-sound-volume',sound.volume);updateSoundControls();});
$('#music-enabled').addEventListener('change',event=>{sound.musicEnabled=event.target.checked;localStorage.setItem('otter-rescue-music-enabled',sound.musicEnabled);sound.unlock();sound.sync();updateSoundControls();});
$('#music-volume').addEventListener('input',event=>{sound.musicVolume=Number(event.target.value);localStorage.setItem('otter-rescue-music-volume',sound.musicVolume);updateSoundControls();});
$('#effects-enabled').addEventListener('change',event=>{sound.enabled=event.target.checked;localStorage.setItem('otter-rescue-sound-enabled',sound.enabled);if(sound.enabled){sound.unlock();sound.play([[523,0,.1],[659,.1,.14]],'triangle');}updateSoundControls();});
$('#effects-volume').addEventListener('input',event=>{sound.volume=Number(event.target.value);localStorage.setItem('otter-rescue-sound-volume',sound.volume);updateSoundControls();});
$('.sound-preview').addEventListener('click',()=>{sound.unlock();sound.play([[523,0,.1],[659,.1,.14]],'triangle');});
document.querySelectorAll('button, [data-nav-modal]').forEach(button=>button.addEventListener('click',()=>{if(!button.closest('#sound-modal'))sound.play([[620,.05,.07]],'sine','effects',.7);}));
updateSoundControls();
