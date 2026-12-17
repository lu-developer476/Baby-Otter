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
 const sets={'Bosque inundado':[[0,420,62,.5],[1,690,62,-.35]],'Estuario nocturno':[[0,620,58,-.55],[1,360,58,.45]],'Cascada cristalina':[[0,500,65,.7],[1,720,65,-.5]]};
 currents=(sets[world.scene]||[[0,330,60,.45],[1,700,60,-.35]]).map(([lane,x,radius,dx])=>applyLane({x,radius,dx,baseRadius:radius},lane));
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

function drawBackground(){
  const [top,horizon,water,land]=scenePalette();context.clearRect(0,0,world.width,world.height);
  const sky=context.createLinearGradient(0,0,0,180);sky.addColorStop(0,top);sky.addColorStop(1,horizon);context.fillStyle=sky;context.fillRect(0,0,1000,185);
  const night=world.scene==='Estuario nocturno';
  context.save();context.globalAlpha=.18;context.fillStyle='#fff7d8';context.beginPath();context.arc(820,58,58,0,Math.PI*2);context.fill();context.restore();
  context.fillStyle=night?'#f6e8af':'#ffd65b';context.beginPath();context.arc(night?790:820,55,night?24:34,0,Math.PI*2);context.fill();
  const cloud=(x,y,s=1)=>{context.save();context.translate(x,y);context.scale(s,s);context.fillStyle='rgba(255,253,245,.94)';context.beginPath();context.arc(0,8,17,Math.PI,0);context.arc(18,0,22,Math.PI,0);context.arc(39,8,16,Math.PI,0);context.lineTo(55,16);context.lineTo(-17,16);context.closePath();context.fill();context.restore();};
  if(!night){cloud(105,46,.9);cloud(635,83,.66);}else{context.fillStyle='rgba(255,255,230,.82)';for(let i=0;i<48;i++)context.fillRect((i*71)%990,10+(i*43)%115,2,2);}
  // Distant wetland ridges and a softer, layered shoreline.
  context.fillStyle='rgba(83,151,112,.22)';context.beginPath();context.moveTo(0,145);context.bezierCurveTo(130,95,245,105,360,147);context.bezierCurveTo(490,92,630,103,770,147);context.bezierCurveTo(860,105,930,112,1000,142);context.lineTo(1000,190);context.lineTo(0,190);context.closePath();context.fill();
  const far=context.createLinearGradient(0,132,0,205);far.addColorStop(0,'#a9d49c');far.addColorStop(.55,land);far.addColorStop(1,'#5d9873');context.fillStyle=far;context.beginPath();context.moveTo(0,135);context.bezierCurveTo(180,105,300,145,470,125);context.bezierCurveTo(660,105,830,140,1000,118);context.lineTo(1000,205);context.lineTo(0,205);context.closePath();context.fill();
  // One continuous basin: cooler in the distance, deeper blue-green in front.
  const wg=context.createLinearGradient(0,178,0,560);wg.addColorStop(0,'#a7e8dc');wg.addColorStop(.19,'#69c7c3');wg.addColorStop(.48,water);wg.addColorStop(.78,'#176f87');wg.addColorStop(1,'#104d6a');context.fillStyle=wg;context.fillRect(0,177,1000,383);
  const depthGlow=context.createRadialGradient(500,205,12,500,355,520);depthGlow.addColorStop(0,'rgba(232,255,242,.34)');depthGlow.addColorStop(.52,'rgba(125,224,208,.12)');depthGlow.addColorStop(1,'rgba(8,63,91,.18)');context.fillStyle=depthGlow;context.fillRect(0,177,1000,383);
  // Natural bank shelves and submerged contours; no painted lane dividers.
  context.fillStyle='rgba(121,177,133,.42)';context.beginPath();context.moveTo(0,178);context.lineTo(88,178);context.bezierCurveTo(63,285,37,430,0,560);context.closePath();context.fill();
  context.beginPath();context.moveTo(1000,178);context.lineTo(912,178);context.bezierCurveTo(937,285,963,430,1000,560);context.closePath();context.fill();
  context.strokeStyle='rgba(229,255,244,.22)';context.lineWidth=3;context.beginPath();context.moveTo(0,180);context.bezierCurveTo(240,171,360,188,510,178);context.bezierCurveTo(710,167,835,184,1000,174);context.stroke();
  for(let row=0;row<9;row++){
    const y=218+row*38,depth=(y-218)/342,span=130+depth*690,phase=world.tick*.012+row*.8;
    context.strokeStyle='rgba(231,255,247,'+(.07+depth*.09)+')';context.lineWidth=1.5+depth;
    context.beginPath();context.moveTo(500-span/2,y+Math.sin(phase)*3);context.bezierCurveTo(500-span*.2,y-8,500+span*.2,y+8,500+span/2,y+Math.sin(phase+1)*3);context.stroke();
    context.strokeStyle='rgba(10,79,101,'+(.035+depth*.04)+')';context.lineWidth=5+depth*5;context.beginPath();context.moveTo(500-span*.42,y+13);context.quadraticCurveTo(500,y+18,500+span*.42,y+13);context.stroke();
  }
  // Soft reflections and underwater stones give the water an actual sense of scale.
  context.fillStyle='rgba(235,255,249,.24)';context.beginPath();context.ellipse(290,247,56,7,-.08,0,Math.PI*2);context.ellipse(735,330,74,8,.06,0,Math.PI*2);context.ellipse(430,465,82,9,-.04,0,Math.PI*2);context.fill();
  const reeds=(x,y,flip=1,s=1)=>{context.save();context.translate(x,y);context.scale(flip*s,s);context.strokeStyle='rgba(47,124,83,.94)';context.lineWidth=4;context.lineCap='round';for(let i=0;i<4;i++){const dx=(i-1.5)*8;context.beginPath();context.moveTo(dx,0);context.quadraticCurveTo(dx-12,-18,dx-8,-43-i%2*9);context.stroke();context.fillStyle='#9b7650';context.beginPath();context.ellipse(dx-8,-45-i%2*9,4,9,-.12,0,Math.PI*2);context.fill();}context.restore();};
  reeds(24,192,1,.9);reeds(976,192,-1,.9);reeds(8,555,1,1.15);reeds(992,555,-1,1.15);
  const lily=(x,y,s=1)=>{context.save();context.translate(x,y);context.scale(s,s);context.fillStyle='rgba(8,88,89,.18)';context.beginPath();context.ellipse(0,6,25,9,0,0,Math.PI*2);context.fill();context.fillStyle='#287f58';context.beginPath();context.ellipse(0,3,22,12,-.12,0,Math.PI*2);context.fill();context.fillStyle='#50b77b';context.beginPath();context.moveTo(0,0);context.arc(0,0,19,.28,Math.PI*2-.28);context.closePath();context.fill();context.strokeStyle='rgba(27,113,74,.6)';context.lineWidth=1.5;context.beginPath();context.moveTo(0,0);context.lineTo(0,-17);context.stroke();for(let i=0;i<6;i++){const a=i*Math.PI/3;context.fillStyle=i%2?'#ff9db3':'#fff0d6';context.beginPath();context.ellipse(Math.cos(a)*6,Math.sin(a)*6-4,4,8,a,0,Math.PI*2);context.fill();}context.fillStyle='#efbb4e';context.beginPath();context.arc(0,-4,3.5,0,Math.PI*2);context.fill();context.restore();};
  lily(205,245,.62);lily(785,295,.72);lily(420,520,.58);
  if(world.scene==='Laguna de juncos'){context.strokeStyle='#356e4d';context.lineWidth=4;for(let x=24;x<980;x+=48){context.beginPath();context.moveTo(x,180);context.quadraticCurveTo(x+12,167,x+10,147);context.stroke();}}
  if(world.scene==='Cascada cristalina'){context.save();context.globalAlpha=.48;const fall=context.createLinearGradient(0,180,0,420);fall.addColorStop(0,'rgba(235,255,255,.42)');fall.addColorStop(.62,'rgba(210,250,255,.2)');fall.addColorStop(1,'rgba(210,250,255,0)');context.fillStyle=fall;context.fillRect(470,180,130,250);context.strokeStyle='rgba(231,255,255,.5)';context.lineWidth=10;for(let x=480;x<=590;x+=30){context.beginPath();context.moveTo(x,185);context.bezierCurveTo(x-12,260,x+12,335,x,410);context.stroke();}context.restore();}
  if(world.scene==='Bosque inundado'){context.fillStyle='rgba(55,93,59,.66)';for(let x=50;x<980;x+=190){context.beginPath();context.arc(x,145,20,Math.PI,0);context.fill();context.beginPath();context.arc(x+17,149,15,Math.PI,0);context.fill();}}
  // Foreground depth shelf and underwater silhouettes: one continuous basin, not separate channels.
  const foreground=context.createLinearGradient(0,360,0,560);foreground.addColorStop(0,'rgba(10,91,111,0)');foreground.addColorStop(.58,'rgba(8,72,96,.12)');foreground.addColorStop(1,'rgba(5,43,69,.34)');context.fillStyle=foreground;context.fillRect(0,360,1000,200);
  for(let i=0;i<6;i++){const x=72+i*174,y=500+(i%2)*27;context.fillStyle='rgba(12,66,75,.18)';context.beginPath();context.ellipse(x,y,35+(i%3)*9,8,Math.sin(i)*.12,0,Math.PI*2);context.fill();context.strokeStyle='rgba(197,244,230,.14)';context.lineWidth=2;context.beginPath();context.ellipse(x+18,y-13,27,4,-.08,0,Math.PI*2);context.stroke();}
  // Sunlit surface glints reinforce the distance-to-foreground scale.
  for(let i=0;i<11;i++){const x=(i*97+world.tick*.18)%1000,y=208+(i*31)%260,w=18+(i%4)*9;context.strokeStyle=`rgba(242,255,246,${.12+(i%3)*.035})`;context.lineWidth=1.4;context.beginPath();context.moveTo(x,y);context.quadraticCurveTo(x+w/2,y-2,x+w,y+Math.sin(world.tick/30+i)*2);context.stroke();}
}
function drawDam(){
 context.save();context.strokeStyle='#75523a';context.lineWidth=18;context.lineCap='round';context.beginPath();context.moveTo(dam.x,210);context.lineTo(dam.x,540);context.stroke();
 context.strokeStyle='#bd8a58';context.lineWidth=5;context.beginPath();context.moveTo(dam.x-7,215);context.lineTo(dam.x-7,535);context.stroke();
 for(let y=230;y<=525;y+=30){context.fillStyle='#d3a06a';context.fillRect(dam.x-13,y-4,26,8);}
 context.fillStyle='#fff9ed';context.font='800 14px Nunito';context.textAlign='center';context.fillText(`REPRESA ${Math.ceil(dam.health)}%`,dam.x+60,198);context.restore();
}
function drawHome(){[0,1].forEach(lane=>{const y=laneY(lane),scale=depthScale(lane);context.save();context.translate(home.x,y);context.scale(scale,scale);context.fillStyle='#5a402f';context.beginPath();context.ellipse(0,-3,30,23,0,0,Math.PI*2);context.fill();context.fillStyle='#162e30';context.beginPath();context.ellipse(0,-3,17,13,0,0,Math.PI*2);context.fill();context.restore();});context.fillStyle='#fff9ed';context.textAlign='center';context.font='bold 16px Nunito';context.fillText('MADRIGUERA',home.x,205);}
function drawTrash(i){const scale=depthScale(i.lane);context.save();context.translate(i.x,i.y);context.scale(scale,scale);if(i.type==='can'){context.fillStyle='#f8f5e8';context.fillRect(-9,-13,18,26);context.fillStyle='#f66d57';context.fillRect(-10,-12,20,5);}if(i.type==='bottle'){context.fillStyle='#d6f1e7';context.fillRect(-8,-10,16,24);context.fillRect(-4,-17,8,8);}if(i.type==='bag'||i.type==='plastic'){context.fillStyle='#8d7182';context.beginPath();context.arc(0,0,15,0,Math.PI*2);context.fill();}context.restore();}
function drawShell(i){const scale=depthScale(i.lane);context.save();context.translate(i.x,i.y);context.scale(scale,scale);context.fillStyle='#ffe6af';context.beginPath();context.arc(0,2,13,Math.PI,0);context.fill();context.strokeStyle='#e59768';context.lineWidth=2;for(let x=-8;x<=8;x+=8){context.beginPath();context.moveTo(0,1);context.lineTo(x,-10);context.stroke();}context.restore();}
function drawEnemy(i){
  const scale=depthScale(i.lane);context.save();context.translate(i.x,i.y);context.scale(scale,scale);const bob=Math.sin(world.tick/12+i.wave)*3;
  if(i.kind==='gull'){
    // A gull floating on the water: level body, folded wings, low head and submerged feet.
    // Its Y coordinate is locked to the selected water lane; it never rises or dives.
    const wake=context.createRadialGradient(0,12,3,0,12,38);wake.addColorStop(0,'rgba(225,255,247,.28)');wake.addColorStop(1,'rgba(225,255,247,0)');context.fillStyle=wake;context.beginPath();context.ellipse(0,13,38,13,0,0,Math.PI*2);context.fill();
    context.strokeStyle='rgba(226,255,247,.62)';context.lineWidth=2;context.beginPath();context.ellipse(0,13,31,7,0,0,Math.PI*2);context.stroke();
    const plumage=context.createLinearGradient(-5,-13,9,14);plumage.addColorStop(0,'#fffefa');plumage.addColorStop(.58,'#e9e8df');plumage.addColorStop(1,'#b9c9c6');context.fillStyle=plumage;context.beginPath();context.ellipse(0,1,23,13,-.04,0,Math.PI*2);context.fill();
    context.fillStyle='#fffdf5';context.beginPath();context.ellipse(-8,-4,13,8,-.12,0,Math.PI*2);context.fill();
    context.fillStyle='#d8ddd8';context.beginPath();context.ellipse(-1,5,17,7,.05,0,Math.PI*2);context.fill();
    context.strokeStyle='rgba(155,169,164,.7)';context.lineWidth=2;context.beginPath();context.moveTo(-15,-2);context.quadraticCurveTo(-3,-8,10,-1);context.moveTo(-13,2);context.quadraticCurveTo(-1,-2,12,4);context.stroke();
    context.fillStyle='#f4bd4f';context.beginPath();context.moveTo(16,-5);context.lineTo(29,-2);context.lineTo(17,1);context.closePath();context.fill();
    context.fillStyle='#253342';context.beginPath();context.arc(13,-8,2.1,0,Math.PI*2);context.fill();context.fillStyle='rgba(255,255,255,.9)';context.beginPath();context.arc(12.4,-8.8,.7,0,Math.PI*2);context.fill();
    context.strokeStyle='#d39a4d';context.lineWidth=2.4;context.lineCap='round';context.beginPath();context.moveTo(-7,11);context.lineTo(-10,17);context.moveTo(6,11);context.lineTo(8,17);context.stroke();
    context.fillStyle='rgba(255,255,255,.55)';context.beginPath();context.ellipse(-16,12,8,2,-.18,0,Math.PI*2);context.ellipse(17,13,9,2,.12,0,Math.PI*2);context.fill();
  }else if(i.kind==='crab'){
    context.strokeStyle='#b84c47';context.lineWidth=4;context.lineCap='round';for(let side of [-1,1]){for(let n=0;n<3;n++){const x=side*(7+n*6);context.beginPath();context.moveTo(x,8);context.lineTo(x+side*(10+n*3),17);context.stroke();}context.beginPath();context.moveTo(side*14,-5);context.quadraticCurveTo(side*25,-20,side*31,-23);context.stroke();context.fillStyle='#f47b62';context.beginPath();context.arc(side*32,-24,7,0,Math.PI*2);context.fill();}
    const shell=context.createLinearGradient(-15,-14,15,18);shell.addColorStop(0,'#ffb47e');shell.addColorStop(.55,'#ed6d58');shell.addColorStop(1,'#b94e4c');context.fillStyle=shell;context.beginPath();context.ellipse(0,2,22,15,0,0,Math.PI*2);context.fill();
    context.fillStyle='#fff';context.beginPath();context.arc(-7,-12,4,0,Math.PI*2);context.arc(7,-12,4,0,Math.PI*2);context.fill();context.fillStyle='#283745';context.beginPath();context.arc(-7,-12,1.8,0,Math.PI*2);context.arc(7,-12,1.8,0,Math.PI*2);context.fill();
  }else if(i.kind==='eel'){
    context.lineCap='round';context.strokeStyle='rgba(17,60,65,.16)';context.lineWidth=16;context.beginPath();context.moveTo(-25,6);context.quadraticCurveTo(-3,-13,13,4);context.quadraticCurveTo(25,17,35,0);context.stroke();
    const g=context.createLinearGradient(0,-12,0,13);g.addColorStop(0,'#92c6a2');g.addColorStop(.5,'#3b8c83');g.addColorStop(1,'#245b61');context.strokeStyle=g;context.lineWidth=12;context.beginPath();context.moveTo(-25,2);context.quadraticCurveTo(-3,-17,13,0);context.quadraticCurveTo(25,15,35,-4);context.stroke();
    context.fillStyle='#f7d85d';context.beginPath();context.arc(-25,2,7,0,Math.PI*2);context.fill();context.fillStyle='#263a45';context.beginPath();context.arc(-27,0,1.8,0,Math.PI*2);context.fill();
  }else if(i.kind==='jellyfish'){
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
  context.fillStyle='rgba(5,55,74,.24)';context.beginPath();context.ellipse(2,20,58,10,0,0,Math.PI*2);context.fill();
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
function render(){drawBackground();if(isDefence())drawDam();else drawHome();for(let lane=0;lane<2;lane++){if(!isDefence()){trash.filter(i=>!i.taken&&i.lane===lane).forEach(drawTrash);shells.filter(i=>!i.taken&&i.lane===lane).forEach(drawShell);}bonuses.filter(i=>i.lane===lane).forEach(drawBonus);enemies.filter(i=>i.lane===lane).forEach(drawEnemy);}drawOtter();}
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
