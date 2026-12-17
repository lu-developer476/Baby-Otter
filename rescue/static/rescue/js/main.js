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
function laneCenter(lane) { return lane === 0 ? 235 : 430; }
function laneBounds(lane) { return lane === 0 ? {min:155,max:315} : {min:355,max:525}; }
function depthScale(y) { const lane=y<335?0:1,bounds=laneBounds(lane); return .72+Math.max(0,Math.min(1,(y-bounds.min)/(bounds.max-bounds.min)))*.48; }
function clampLaneDepth(y) { return Math.max(160,Math.min(520,y)); }
function collisionRadius(a,b) { return (a.radius||0)*depthScale(a.y)+(b.radius||0)*depthScale(b.y); }

function scenePalette() {
  return {
    'Delta al atardecer': ['#ffc66e', '#ff9f75', '#42aeb8', '#438f77'],
    'Laguna de juncos': ['#d4f1bd', '#80c89d', '#2697aa', '#487e5d'],
    'Bosque inundado': ['#bdd7c3', '#718f6a', '#397f8a', '#365642'],
    'Estuario nocturno': ['#172a50', '#55457e', '#1d738e', '#1c4c62'],
    'Cascada cristalina': ['#d7f7fa', '#87d6e0', '#279bb2', '#4d9d94']
  }[world.scene] || ['#ffc66e', '#ff9f75', '#42aeb8', '#438f77'];
}

function resetGame() {
  const layouts = {
    'Delta al atardecer': [[0,190,190],[1,250,395],[0,350,270],[1,410,475],[0,510,220],[1,570,430],[0,680,295],[1,735,385],[0,835,245],[1,875,490]],
    'Laguna de juncos': [[1,180,460],[0,260,250],[1,350,390],[0,420,185],[1,515,485],[0,590,285],[1,680,410],[0,745,220],[1,830,500],[0,890,275]],
    'Bosque inundado': [[0,175,285],[1,245,385],[0,345,205],[1,415,480],[0,510,300],[1,585,420],[0,675,235],[1,750,505],[0,845,275],[1,900,395]],
    'Estuario nocturno': [[1,190,500],[0,260,185],[1,350,410],[0,430,285],[1,515,475],[0,590,220],[1,680,390],[0,750,305],[1,840,440],[0,900,175]],
    'Cascada cristalina': [[0,180,200],[1,250,400],[0,350,300],[1,420,500],[0,510,175],[1,580,450],[0,675,275],[1,750,385],[0,840,230],[1,900,490]]
  }[world.scene] || [[0,190,190],[1,250,395],[0,350,270],[1,410,475],[0,510,220],[1,570,430],[0,680,295],[1,735,385],[0,835,245],[1,875,490]];
  player={lane:0,x:125,y:235,radius:25,health:difficultyConfig().startingHealth,collected:0,shells:0,score:0,invincible:0,shield:0};
  home={x:900,y:335,radius:46};dam={x:92,y:335,health:100,maxHealth:100,branches:0};
  trash=layouts.map(([lane,x,y],index)=>({lane,x,y,type:['can','bag','bottle'][index%3],radius:index%3===1?17:14,taken:false}));
  shells=layouts.slice(0,5).map(([lane,x,y],index)=>({lane,x:x+(index%2?28:-28),y:clampLaneDepth(y+(index%2?18:-18)),radius:12,taken:false}));
  const currentSets={
    'Bosque inundado':[[0,420,260,62,.5,-.2],[1,690,445,62,-.35,.25]],
    'Estuario nocturno':[[0,620,220,58,-.55,.12],[1,360,470,58,.45,-.18]],
    'Cascada cristalina':[[0,500,285,65,.7,.12],[1,720,405,65,-.5,-.12]]
  };
  const chosenCurrents=currentSets[world.scene]||[[0,330,250,60,.45,-.12],[1,700,450,60,-.35,.16]];
  currents=chosenCurrents.map(([lane,x,y,radius,dx,dy])=>({lane,x,y,radius,dx,dy}));
  enemies=isDefence()||isFreeExplore()?[]:Array.from({length:difficultyConfig().enemyCount},(_,i)=>roamingEnemy(i));
  bonuses=[];world.tick=0;world.level=1;world.spawn=0;world.playing=true;world.paused=false;
  pauseButton.textContent='Ⅱ';pauseButton.setAttribute('aria-label','Pausar partida');pauseButton.setAttribute('aria-pressed','false');
  const goals={'En equipo':'Reuní los residuos y avanzá hasta la madriguera.','Exploración libre':'Explorá los dos carriles horizontales y recogé lo que encuentres.','Defensa de represa':'Protegé la represa y reuní ramas.','Contrarreloj':'Tenés 90 segundos: reuní tantos residuos y conchas como puedas.','Rescate de fauna':'Reuní todos los residuos y las cinco conchas; después llegá a la madriguera.'};
  hud.goal.textContent=goals[world.mode]||goals['En equipo'];
  updateHud(isDefence()?'¡Dos carriles horizontales! Interceptá amenazas y reuní recursos.':goals[world.mode]);
}

function roamingEnemy(index) {
  const kinds=world.scene==='Estuario nocturno'?['jellyfish','eel','gull','crab']:world.scene==='Bosque inundado'?['beaver','eel','crab','gull']:['gull','crab','eel','turtle'];
  const kind=kinds[index%kinds.length],lane=index%2,bounds=laneBounds(lane),y=random(bounds.min+18,bounds.max-18),x=170+(index*137)%650;
  return {lane,x,y,kind,radius:kind==='beaver'?25:kind==='jellyfish'?19:21,speed:random(.75,1.25)*difficultyBase(),direction:index%2?1:-1,wave:index*2};
}
function spawnDefence() {
  const level=1+Math.floor(world.tick/600);if(level>world.level){world.level=level;sound.play([[392,0,.12],[523,.13,.18]],'triangle');updateHud(`¡Oleada ${level}! Las amenazas avanzan por los dos carriles.`);}
  const interval=Math.max(26,112-world.level*7-difficultyConfig().spawnReduction);
  if(++world.spawn<interval)return;world.spawn=0;
  const lane=Math.random()<.5?0:1,bounds=laneBounds(lane),y=random(bounds.min+18,bounds.max-18),x=1020,roll=Math.random();
  if(roll<.22){bonuses.push({lane,x,y,kind:Math.random()<.5?'branch':'heart',radius:15,speed:2.1+world.level*.08});return;}
  const kinds=['log','plastic','beaver','gull','eel'],kind=kinds[Math.floor(Math.random()*Math.min(kinds.length,2+Math.ceil(world.level/2)))];
  enemies.push({lane,x,y,kind,radius:kind==='log'?25:21,speed:(1.55+world.level*.13)*difficultyBase(),direction:-1,wave:random(0,6),attacking:true});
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

function drawBackground() {
  const [top,horizon,water,land]=scenePalette();context.clearRect(0,0,world.width,world.height);
  const sky=context.createLinearGradient(0,0,0,140);sky.addColorStop(0,top);sky.addColorStop(1,horizon);context.fillStyle=sky;context.fillRect(0,0,world.width,140);
  context.fillStyle=world.scene==='Estuario nocturno'?'#f6e8af':'#ffd65b';context.beginPath();context.arc(world.scene==='Estuario nocturno'?790:820,55,world.scene==='Estuario nocturno'?24:34,0,Math.PI*2);context.fill();
  const cloud=(x,y,s=1)=>{context.save();context.translate(x,y);context.scale(s,s);context.fillStyle='rgba(255,253,245,.92)';context.beginPath();context.arc(0,8,17,Math.PI,0);context.arc(18,0,22,Math.PI,0);context.arc(39,8,16,Math.PI,0);context.lineTo(55,16);context.lineTo(-17,16);context.closePath();context.fill();context.restore();};
  if(world.scene!=='Estuario nocturno'){cloud(105,46,.9);cloud(635,83,.66);}else{context.fillStyle='rgba(255,255,230,.82)';for(let i=0;i<48;i++)context.fillRect((i*71)%990,10+(i*43)%115,2,2);}
  context.fillStyle='rgba(137,198,145,.5)';context.beginPath();context.moveTo(0,130);context.bezierCurveTo(150,90,280,125,430,112);context.bezierCurveTo(620,88,790,126,1000,105);context.lineTo(1000,150);context.lineTo(0,150);context.closePath();context.fill();
  const bank=context.createLinearGradient(0,120,0,160);bank.addColorStop(0,land);bank.addColorStop(1,'rgba(91,151,102,.96)');context.fillStyle=bank;context.fillRect(0,135,1000,25);
  const drawChannel=(y1,y2)=>{const g=context.createLinearGradient(0,y1,0,y2);g.addColorStop(0,'#8ce1e1');g.addColorStop(.2,water);g.addColorStop(.72,'#176f87');g.addColorStop(1,'#104d6a');context.fillStyle=g;context.fillRect(65,y1,870,y2-y1);context.fillStyle='rgba(237,255,244,.35)';context.fillRect(65,y1,870,4);context.fillRect(65,y2-4,870,4);};
  // Two distinct horizontal waterways, each running left-to-right with its own depth gradient.
  drawChannel(160,320);drawChannel(355,535);
  context.fillStyle='rgba(91,151,102,.98)';context.fillRect(0,140,65,420);context.fillRect(935,140,65,420);
  context.fillStyle='rgba(77,139,91,.98)';context.fillRect(65,320,870,35);
  [260,740].forEach(x=>{context.fillStyle='rgba(115,190,156,.9)';context.beginPath();context.roundRect(x-34,316,68,43,14);context.fill();context.strokeStyle='rgba(215,255,235,.45)';context.lineWidth=3;context.beginPath();context.moveTo(x-24,337);context.lineTo(x+24,337);context.stroke();});
  context.strokeStyle='rgba(237,255,244,.3)';context.lineWidth=3;[160,320,355,535].forEach(y=>{context.beginPath();context.moveTo(65,y);context.lineTo(935,y);context.stroke();});
  const reeds=(x,y,flip=1)=>{context.save();context.translate(x,y);context.scale(flip,1);context.strokeStyle='rgba(55,137,88,.9)';context.lineWidth=4;context.lineCap='round';for(let i=0;i<3;i++){const dy=(i-1)*8;context.beginPath();context.moveTo(0,dy);context.quadraticCurveTo(-17,dy-8,-30-i*4,dy-5);context.stroke();context.fillStyle='#9b7650';context.beginPath();context.ellipse(-32-i*4,dy-5,8,4,-.12,0,Math.PI*2);context.fill();}context.restore();};
  for(let x=110;x<930;x+=165){reeds(x,150,1);reeds(x,330,1);reeds(x,545,-1);}
  const lily=(x,y,s=1)=>{context.save();context.translate(x,y);context.scale(s,s);context.fillStyle='#45a96f';context.beginPath();context.moveTo(0,0);context.arc(0,0,18,.28,Math.PI*2-.28);context.closePath();context.fill();context.fillStyle='#ff91a5';context.beginPath();context.arc(2,-3,5,0,Math.PI*2);context.fill();context.restore();};
  lily(205,185,.72);lily(600,295,.62);lily(785,390,.72);lily(420,500,.68);
  context.strokeStyle='rgba(220,255,250,.22)';context.lineWidth=2;for(let x=120;x<900;x+=115){context.beginPath();context.moveTo(x,215);context.quadraticCurveTo(x+35,205,x+68,215);context.stroke();context.beginPath();context.moveTo(x+28,430);context.quadraticCurveTo(x+62,420,x+96,430);context.stroke();}
  if(world.scene==='Laguna de juncos'){context.strokeStyle='#356e4d';context.lineWidth=4;for(let x=90;x<930;x+=48){context.beginPath();context.moveTo(x,146);context.lineTo(x+10,122);context.moveTo(x+18,548);context.lineTo(x+30,525);context.stroke();}}
  if(world.scene==='Cascada cristalina'){context.save();context.globalAlpha=.55;[0,1].forEach(lane=>{const cy=laneCenter(lane);context.strokeStyle='#eaffff';context.lineWidth=12;context.beginPath();context.moveTo(520,cy-45);context.bezierCurveTo(550,cy-20,550,cy+20,580,cy+45);context.stroke();});context.restore();}
  if(world.scene==='Bosque inundado'){context.fillStyle='rgba(55,93,59,.7)';for(let x=120;x<930;x+=190){context.beginPath();context.arc(x,142,20,Math.PI,0);context.fill();}}
}
function drawDam() {
  context.save();context.translate(dam.x,dam.y);context.strokeStyle='#75523a';context.lineWidth=18;context.lineCap='round';
  context.beginPath();context.moveTo(0,-190);context.lineTo(0,190);context.stroke();
  context.strokeStyle='#bd8a58';context.lineWidth=5;context.beginPath();context.moveTo(-7,-184);context.lineTo(-7,184);context.stroke();
  for(let y=-170;y<=170;y+=30){context.fillStyle='#d3a06a';context.fillRect(-13,y-4,26,8);}
  context.fillStyle='#fff9ed';context.font='800 14px Nunito';context.textAlign='center';context.fillText(`REPRESA ${Math.ceil(dam.health)}%`,0,-205);context.restore();
}
function drawHome(){[0,1].forEach(lane=>{const y=laneCenter(lane);context.fillStyle='#5a402f';context.beginPath();context.arc(home.x,y,34,Math.PI/2,Math.PI*1.5);context.fill();context.fillStyle='#162e30';context.beginPath();context.arc(home.x+9,y,17,Math.PI/2,Math.PI*1.5);context.fill();});context.fillStyle='#fff9ed';context.textAlign='center';context.font='bold 16px Nunito';context.fillText('MADRIGUERA',home.x-4,145);}
function drawTrash(i){ context.save();context.translate(i.x,i.y);context.scale(depthScale(i.y),depthScale(i.y)); if(i.type==='can'){context.fillStyle='#f8f5e8';context.fillRect(-9,-13,18,26);context.fillStyle='#f66d57';context.fillRect(-10,-12,20,5);} if(i.type==='bottle'){context.fillStyle='#d6f1e7';context.fillRect(-8,-10,16,24);context.fillRect(-4,-17,8,8);} if(i.type==='bag'||i.type==='plastic'){context.fillStyle='#8d7182';context.beginPath();context.arc(0,0,15,0,Math.PI*2);context.fill();}context.restore(); }
function drawShell(i){context.save();context.translate(i.x,i.y);context.scale(depthScale(i.y),depthScale(i.y));context.fillStyle='#ffe6af';context.beginPath();context.arc(0,2,13,Math.PI,0);context.fill();context.strokeStyle='#e59768';context.lineWidth=2;for(let x=-8;x<=8;x+=8){context.beginPath();context.moveTo(0,1);context.lineTo(x,-10);context.stroke();}context.restore();}
function drawEnemy(i){ context.save();context.translate(i.x,i.y);context.scale(depthScale(i.y),depthScale(i.y)); const bob=Math.sin(world.tick/12+i.wave)*4;
  if(i.kind==='gull'){context.translate(0,bob);context.fillStyle='#f5f2e8';context.beginPath();context.ellipse(0,0,18,10,0,0,Math.PI*2);context.fill();context.strokeStyle='#5d5576';context.lineWidth=6;context.beginPath();context.moveTo(-4,0);context.lineTo(-22,-10);context.moveTo(4,0);context.lineTo(22,-10);context.stroke();context.fillStyle='#f6bc48';context.fillRect(16,-2,10,4);}
  else if(i.kind==='crab'){context.fillStyle='#e96b52';context.beginPath();context.ellipse(0,2,21,14,0,0,Math.PI*2);context.fill();context.strokeStyle='#e96b52';context.lineWidth=4;for(let x=-14;x<=14;x+=9){context.beginPath();context.moveTo(x,8);context.lineTo(x+(x<0?-7:7),18);context.stroke();}}
  else if(i.kind==='eel'){context.rotate(bob*.04);context.strokeStyle='#334c55';context.lineWidth=12;context.lineCap='round';context.beginPath();context.moveTo(-18,0);context.quadraticCurveTo(0,-15,19,1);context.stroke();context.fillStyle='#f7d85d';context.beginPath();context.arc(18,1,5,0,Math.PI*2);context.fill();}
  else if(i.kind==='jellyfish'){context.fillStyle='#d98bc7';context.beginPath();context.arc(0,-4,16,Math.PI,0);context.fill();context.strokeStyle='#d98bc7';context.lineWidth=3;for(let x=-10;x<=10;x+=7){context.beginPath();context.moveTo(x,0);context.quadraticCurveTo(x+4,14,x,20);context.stroke();}}
  else if(i.kind==='beaver'){context.fillStyle='#76503b';context.beginPath();context.ellipse(0,0,25,15,0,0,Math.PI*2);context.fill();context.fillStyle='#efc687';context.fillRect(16,-4,8,10);}
  else {context.rotate(.25);context.strokeStyle='#795137';context.lineWidth=15;context.beginPath();context.moveTo(-25,0);context.lineTo(25,0);context.stroke();} context.restore(); }
function drawBonus(i){context.save();context.translate(i.x,i.y);context.scale(depthScale(i.y),depthScale(i.y));context.fillStyle=i.kind==='branch'?'#745038':'#f66d57';context.beginPath();context.arc(0,0,16,0,Math.PI*2);context.fill();context.fillStyle='#fff9ed';context.font='bold 20px sans-serif';context.fillText(i.kind==='branch'?'➕':'♥',-10,7);context.restore();}
function drawOtter(){const {x,y,radius}=player;context.save();context.translate(x,y);const scale=depthScale(y);context.scale(-scale,scale);if(player.invincible>0&&Math.floor(player.invincible/5)%2)context.globalAlpha=.45;context.fillStyle='#704a36';context.beginPath();context.ellipse(8,7,radius*1.35,radius*.78,0,0,Math.PI*2);context.fill();context.fillStyle='#8c6246';context.beginPath();context.arc(-13,-5,radius*.78,0,Math.PI*2);context.fill();context.fillStyle='#162e30';context.beginPath();context.arc(-22,-7,3.5,0,Math.PI*2);context.arc(-8,-7,3.5,0,Math.PI*2);context.fill();context.save();context.scale(-1,1);context.textAlign='center';context.textBaseline='bottom';context.font='800 15px Nunito';context.lineWidth=4;context.strokeStyle='#fff9ed';context.strokeText(world.otterName,0,-radius-12);context.fillStyle='#163e43';context.fillText(world.otterName,0,-radius-12);context.restore();if(player.shield>0){context.strokeStyle='#ffe476';context.lineWidth=4;context.beginPath();context.arc(0,0,42,0,Math.PI*2);context.stroke();}context.restore();}
function movePlayer(){
  const speed=difficultyConfig().playerSpeed*(player.shield>0?1.08:1);
  if(world.keys.ArrowLeft)player.x-=speed;if(world.keys.ArrowRight)player.x+=speed;
  if(world.keys.ArrowUp)player.y-=speed;if(world.keys.ArrowDown)player.y+=speed;
  player.x=Math.max(105,Math.min(925,player.x));
  const atShallowCrossing=(player.x>=226&&player.x<=294)||(player.x>=706&&player.x<=774);
  if(!atShallowCrossing){if(player.lane===0)player.y=Math.max(160,Math.min(320,player.y));else player.y=Math.max(355,Math.min(520,player.y));}
  else player.y=clampLaneDepth(player.y);
  player.lane=player.y<337?0:1;
}
function hit(message){if(player.invincible>0||player.shield>0)return;player.health--;player.invincible=80;sound.play([[180,0,.17],[130,.1,.22]], 'sawtooth');updateHud(message);if(!player.health)endGame(`${world.otterName} necesita descansar. Usá Reiniciar para intentarlo de nuevo.`);}
function endGame(message){if(!world.playing)return;world.playing=false;sound.stopMusic();const statsKey='otter-rescue-stats';let stats={games:0,trash:0,shells:0};try{stats={...stats,...JSON.parse(localStorage.getItem(statsKey)||'{}')};}catch{}stats.games++;stats.trash+=player.collected;stats.shells+=player.shells;localStorage.setItem(statsKey,JSON.stringify(stats));const best=Math.max(highScore(),player.score);localStorage.setItem('otter-rescue-high-score',best);updateBest(best);updateHud(message);}
function finishMission(){const bonus=player.shells===shells.length?100:0;player.score+=bonus;sound.play([[523,0,.12],[659,.13,.12],[784,.26,.28]], 'triangle');hud.goal.textContent=bonus?'¡Colección completa! +100 puntos':'Volvé a explorar para encontrar las conchas';endGame(`¡Misión cumplida! ${bonus?'¡Bonus de exploradora!':`${world.otterName} volvió con su familia.`} 🦦`);}
function updateExplore(){
  const level=1+Math.floor(world.tick/720);
  if(level>world.level){world.level=level;if(!isFreeExplore())enemies.push(roamingEnemy(enemies.length+level));sound.play([[330,0,.14],[440,.12,.16]], 'triangle');updateHud(`¡El humedal cambia! Nivel de desafío ${level}.`);}
  currents.forEach(c=>{if(distance(player,c)<c.radius){player.x+=c.dx;player.y+=c.dy;}});
  trash.forEach(i=>{if(!i.taken&&distance(player,i)<player.radius+i.radius){i.taken=true;player.collected++;player.score+=20;sound.play([[294,0,.09],[392,.08,.13]], 'sine');updateHud('¡Residuo rescatado! +20 puntos');}});
  shells.forEach(i=>{if(!i.taken&&distance(player,i)<player.radius+i.radius){i.taken=true;player.shells++;player.score+=15;sound.play([[659,0,.1],[880,.09,.16]], 'triangle');updateHud('¡Concha encontrada! +15 puntos');}});
  enemies.forEach(i=>{const bounds=laneBounds(i.lane);i.y=Math.max(bounds.min+12,Math.min(bounds.max-12,i.y+Math.sin((world.tick+i.wave)/25)*.42));i.x+=Math.sin((world.tick+i.wave)/34)*.45;if(distance(player,i)<collisionRadius(player,i))hit('¡Un invasor te bloqueó el paso!');});
  const allTrash=player.collected===trash.length,allShells=player.shells===shells.length;
  const reachedHome=player.x>=home.x-player.radius-24;
  if(world.mode==='En equipo'&&allTrash&&reachedHome)finishMission();
  if(world.mode==='Rescate de fauna'&&allTrash&&allShells&&reachedHome)finishMission();
}
function updateDefence(){
  spawnDefence();
  enemies.forEach(i=>{
    i.x-=i.speed;i.y+=Math.sin((world.tick+i.wave)/22)*.35;
    if(distance(player,i)<collisionRadius(player,i)){i.x=-100;player.score+=12;dam.branches++;sound.play([[440,0,.1],[587,.1,.14]],'square');updateHud('¡Atajaste una amenaza! +12 puntos');}
    if(i.x>-50&&i.x<dam.x+24){i.x=-100;dam.health-=i.kind==='beaver'?18:11;sound.play([[160,0,.2]],'sawtooth');updateHud('¡La represa recibió un golpe!');}
  });
  bonuses.forEach(i=>{
    i.x-=i.speed;
    if(distance(player,i)<player.radius+i.radius){i.x=-100;if(i.kind==='branch'){dam.branches++;dam.health=Math.min(100,dam.health+12);player.score+=18;sound.play([[392,0,.1],[523,.1,.14]],'triangle');updateHud('¡Rama entregada! Represa reparada.');}else{player.health=Math.min(3,player.health+1);player.shield=220;sound.play([[523,0,.1],[659,.1,.16]],'sine');updateHud('¡Corazón de río! Escudo temporal.');}}
  });
  enemies=enemies.filter(i=>i.x>-60&&i.x<1080);bonuses=bonuses.filter(i=>i.x>-60&&i.x<1080);
  if(dam.health<=0)endGame('La represa cedió. Reuní ramas y atajá las amenazas antes de que lleguen al dique.');
}
function update(){if(!world.playing||world.paused)return;world.tick++;movePlayer();isDefence()?updateDefence():updateExplore();if(world.mode==='Contrarreloj'){const seconds=Math.max(0,90-Math.floor(world.tick/60));if(world.tick%30===0)hud.message.textContent=`Contrarreloj: ${seconds} s · residuos ${player.collected}/${trash.length} · conchas ${player.shells}/${shells.length}`;if(world.tick>=5400)endGame(`¡Tiempo! ${player.collected} residuos y ${player.shells} conchas reunidas.`);}if(player.invincible>0)player.invincible--;if(player.shield>0)player.shield--;}
function render(){drawBackground();if(isDefence())drawDam();else{drawHome();trash.filter(i=>!i.taken).forEach(drawTrash);shells.filter(i=>!i.taken).forEach(drawShell);}bonuses.forEach(drawBonus);enemies.forEach(drawEnemy);drawOtter();}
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
window.addEventListener('keydown',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;if(k==='p'&&!e.repeat){togglePause();e.preventDefault();return;}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){world.keys[k]=true;e.preventDefault();}});window.addEventListener('keyup',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))world.keys[e.key]=false;});window.addEventListener('blur',clearMovement);

pauseButton.addEventListener('click',togglePause);$('#restart-game').addEventListener('click',beginGame);$('#start-game').addEventListener('click',()=>{readyModal.close();beginGame();});gameForm.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(gameForm);world.otterName=String(f.get('otterName')||'').trim()||'Nala';localStorage.setItem('otter-rescue-name',world.otterName);otterNameInput.value=world.otterName;$('#game-title').textContent=`Guiá a ${world.otterName} a casa`;$('#ready-title').textContent=`${world.otterName}, ¡a jugar!`;world.mode=f.get('mode');world.difficulty=f.get('difficulty');world.scene=f.get('scene');const modeDescriptions={'En equipo':'Coordiná la limpieza y regresá a casa.','Exploración libre':'Sin amenazas ni presión: recorré los dos canales a tu ritmo.','Defensa de represa':'Interceptá las amenazas y reuní ramas para mantener la represa en pie.','Contrarreloj':'Tenés 90 segundos para reunir la mayor cantidad de residuos y conchas.','Rescate de fauna':'Reuní todos los residuos y las cinco conchas antes de regresar a casa.'};hud.summary.textContent=`${world.otterName} · ${world.mode} · ${world.scene} · Dificultad: ${world.difficulty}. ${modeDescriptions[world.mode]}`;$('#ready-mode-description').textContent=`${modeDescriptions[world.mode]} Escenario: ${world.scene}. Dificultad: ${world.difficulty}.`;game.hidden=false;modal.close();game.focus({preventScroll:true});resetGame();render();readyModal.showModal?.();});updateBest();
soundToggle.addEventListener('click',()=>{sound.enabled=!sound.enabled;localStorage.setItem('otter-rescue-sound-enabled',sound.enabled);if(sound.enabled){sound.unlock();sound.play([[523,0,.1],[659,.1,.14]], 'triangle');}updateSoundControls();});
soundVolume.addEventListener('input',()=>{sound.volume=Number(soundVolume.value);localStorage.setItem('otter-rescue-sound-volume',sound.volume);updateSoundControls();});
$('#music-enabled').addEventListener('change',event=>{sound.musicEnabled=event.target.checked;localStorage.setItem('otter-rescue-music-enabled',sound.musicEnabled);sound.unlock();sound.sync();updateSoundControls();});
$('#music-volume').addEventListener('input',event=>{sound.musicVolume=Number(event.target.value);localStorage.setItem('otter-rescue-music-volume',sound.musicVolume);updateSoundControls();});
$('#effects-enabled').addEventListener('change',event=>{sound.enabled=event.target.checked;localStorage.setItem('otter-rescue-sound-enabled',sound.enabled);if(sound.enabled){sound.unlock();sound.play([[523,0,.1],[659,.1,.14]],'triangle');}updateSoundControls();});
$('#effects-volume').addEventListener('input',event=>{sound.volume=Number(event.target.value);localStorage.setItem('otter-rescue-sound-volume',sound.volume);updateSoundControls();});
$('.sound-preview').addEventListener('click',()=>{sound.unlock();sound.play([[523,0,.1],[659,.1,.14]],'triangle');});
document.querySelectorAll('button, [data-nav-modal]').forEach(button=>button.addEventListener('click',()=>{if(!button.closest('#sound-modal'))sound.play([[620,.05,.07]],'sine','effects',.7);}));
updateSoundControls();
