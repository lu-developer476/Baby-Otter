const $ = (selector) => document.querySelector(selector);
const modal = $('#game-modal'); const gameForm = $('#game-form'); const game = $('#game'); const otterNameInput = $('#otter-name');
otterNameInput.value = localStorage.getItem('otter-rescue-name') || 'Nala';
const canvas = $('#otter-canvas'); const context = canvas.getContext('2d'); const readyModal = $('#ready-modal');
const hud = { trash: $('#trash-count'), shells: $('#shell-count'), enemies: $('#enemy-count'), health: $('#health-count'), score: $('#score-count'), message: $('#game-message'), goal: $('#bonus-goal'), best: $('#best-score'), summary: $('#game-summary') };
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
let player, trash, shells, enemies, currents, home, dam, bonuses, animation;
const random = (min, max) => Math.random() * (max - min) + min;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const highScore = () => Number(localStorage.getItem('otter-rescue-high-score') || 0);
const difficultyBase = () => world.difficulty === 'Guardiana' ? 1.35 : 1;
const isDefence = () => world.mode === 'Defensa de represa';
function updateBest(score = highScore()) { hud.best.textContent = `${score} puntos`; }
function laneCenter(lane, y) {
  const depth = Math.max(0, Math.min(1, (y - 145) / 815));
  const spread = 54 + depth * 82;
  return 270 + (lane === 0 ? -spread : spread);
}
function scenePalette() {
  return {
    'Delta al atardecer': ['#ffc66e', '#ff9f75', '#42aeb8', '#438f77'],
    'Laguna de juncos': ['#d4f1bd', '#80c89d', '#2697aa', '#487e5d'],
    'Bosque inundado': ['#bdd7c3', '#718f6a', '#397f8a', '#365642'],
    'Estuario nocturno': ['#172a50', '#55457e', '#1d738e', '#1c4c62'],
  }[world.scene];
}
function resetGame() {
  const layouts = {
    'Delta al atardecer': [[0,220],[1,285],[0,370],[1,445],[0,535],[1,625],[0,715],[1,790],[0,860],[1,905]],
    'Laguna de juncos': [[1,210],[0,295],[1,385],[0,470],[1,560],[0,650],[1,735],[0,815],[1,885],[0,925]],
    'Bosque inundado': [[0,235],[1,315],[0,405],[1,490],[0,580],[1,665],[0,755],[1,830],[0,890],[1,930]],
    'Estuario nocturno': [[1,225],[0,305],[1,395],[0,485],[1,575],[0,660],[1,745],[0,825],[1,890],[0,930]],
  }[world.scene];
  player = { lane: 0, laneCooldown: 0, x: laneCenter(0, 820), y: 820, radius: 25, health: 3, collected: 0, shells: 0, score: 0, invincible: 0, shield: 0 };
  home = { x: 270, y: 155, radius: 47 };
  dam = { x: 270, y: 175, health: 100, maxHealth: 100, branches: 0 };
  trash = layouts.map(([lane, y], index) => ({ lane, x: laneCenter(lane, y), y, type: ['can','bag','bottle'][index % 3], radius: index % 3 === 1 ? 17 : 14, taken: false }));
  shells = layouts.slice(0, 5).map(([lane, y], index) => { const shellY = Math.min(910, y + (index % 2 ? 48 : -42)); return { lane, x: laneCenter(lane, shellY), y: shellY, radius: 12, taken: false }; });
  currents = world.scene === 'Bosque inundado' ? [{lane:0,x:laneCenter(0,470),y:470,radius:72,dx:0,dy:-.7},{lane:1,x:laneCenter(1,720),y:720,radius:68,dx:0,dy:.5}] : world.scene === 'Estuario nocturno' ? [{lane:0,x:laneCenter(0,610),y:610,radius:68,dx:0,dy:-.8},{lane:1,x:laneCenter(1,390),y:390,radius:65,dx:0,dy:.55}] : [{lane:0,x:laneCenter(0,450),y:450,radius:70,dx:0,dy:-.55},{lane:1,x:laneCenter(1,720),y:720,radius:68,dx:0,dy:.45}];
  enemies = isDefence() ? [] : Array.from({ length: 5 + (world.difficulty === 'Guardiana' ? 2 : 0) }, (_, i) => roamingEnemy(i));
  bonuses = []; world.tick = 0; world.level = 1; world.spawn = 0; world.playing = true; world.paused = false;
  pauseButton.textContent = 'Ⅱ Pausar'; pauseButton.setAttribute('aria-pressed', 'false');
  hud.goal.textContent = isDefence() ? 'Protegé la represa y reuní ramas' : `Encontrá ${shells.length} conchas perdidas`;
  updateHud(isDefence() ? '¡Dos canales, un humedal! Interceptá amenazas y reuní recursos.' : 'Nadá por los dos carriles, limpiá el agua y encontrá las conchas.');
}
function roamingEnemy(index) {
  const kinds = world.scene === 'Estuario nocturno' ? ['jellyfish','eel','gull','crab'] : world.scene === 'Bosque inundado' ? ['beaver','eel','crab','gull'] : ['gull','crab','eel','turtle'];
  const kind = kinds[index % kinds.length], lane = index % 2, y = 220 + (index * 117) % 650;
  return { lane, x: laneCenter(lane, y), y, kind, radius: kind === 'beaver' ? 25 : kind === 'jellyfish' ? 19 : 21, speed: random(.75,1.25) * difficultyBase(), direction: index % 2 ? 1 : -1, wave: index * 2 };
}
function spawnDefence() {
  const level = 1 + Math.floor(world.tick / 600); if (level > world.level) { world.level = level; sound.play([[392,0,.12],[523,.13,.18]], 'triangle'); updateHud(`¡Oleada ${level}! Las amenazas avanzan por los dos canales.`); }
  const interval = Math.max(30, 92 - world.level * 7 - (world.difficulty === 'Guardiana' ? 12 : 0));
  if (++world.spawn < interval) return; world.spawn = 0;
  const lane = Math.random() < .5 ? 0 : 1, y = 965, x = laneCenter(lane, y), roll = Math.random();
  if (roll < .22) { bonuses.push({lane,x,y,kind: Math.random() < .5 ? 'branch' : 'heart',radius:15,speed:2.1 + world.level*.08}); return; }
  const kinds = ['log','plastic','beaver','gull','eel']; const kind = kinds[Math.floor(Math.random() * Math.min(kinds.length, 2 + Math.ceil(world.level / 2)))];
  enemies.push({lane,x,y,kind,radius:kind === 'log' ? 25 : 21,speed:(1.55 + world.level * .13) * difficultyBase(),direction:-1,wave:random(0,6),attacking:true});
}
function updateHud(message) {
  hud.trash.textContent = isDefence() ? `${dam.branches} ramas` : `${player.collected} / ${trash.length}`;
  hud.shells.textContent = isDefence() ? `${Math.ceil(dam.health)}%` : `${player.shells} / ${shells.length}`;
  hud.enemies.textContent = isDefence() ? `${enemies.length} · oleada ${world.level}` : enemies.length;
  hud.health.textContent = player.health; hud.score.textContent = player.score; if (message) hud.message.textContent = message;
}
function drawBackground() {
  const [top, horizon, water, land] = scenePalette();
  context.clearRect(0,0,540,960);
  const sky = context.createLinearGradient(0,0,0,190); sky.addColorStop(0,top); sky.addColorStop(1,horizon);
  context.fillStyle = sky; context.fillRect(0,0,540,190);
  context.fillStyle = world.scene === 'Estuario nocturno' ? '#f6e8af' : '#fff0a8';
  context.beginPath(); context.arc(world.scene === 'Estuario nocturno' ? 390 : 405,72,world.scene === 'Estuario nocturno' ? 25 : 37,0,Math.PI*2); context.fill();
  if(world.scene === 'Estuario nocturno'){context.fillStyle='rgba(255,255,230,.82)';for(let i=0;i<40;i++)context.fillRect((i*71)%530,12+(i*43)%128,2,2);}
  context.fillStyle = land;
  context.beginPath(); context.moveTo(0,135); context.quadraticCurveTo(110,105,190,153); context.quadraticCurveTo(270,118,350,153); context.quadraticCurveTo(455,100,540,140); context.lineTo(540,960); context.lineTo(0,960); context.closePath(); context.fill();
  if(world.scene === 'Bosque inundado'){
    for(let side=0;side<2;side++){for(let i=0;i<5;i++){const x=side===0?28+i*24:512-i*24,y=135+i*12;context.fillStyle='#365c45';context.fillRect(x-7,y,14,210+i*18);context.beginPath();context.arc(x,y,42,0,Math.PI*2);context.fill();}}
  } else {
    context.fillStyle = 'rgba(42,94,67,.42)';
    for(let i=0;i<13;i++){const x=i*45+10;context.beginPath();context.arc(x,155+(i%3)*10,23+(i%2)*8,Math.PI,0);context.fill();}
  }
  const depth = context.createLinearGradient(0,145,0,960); depth.addColorStop(0,'#4bb3bd'); depth.addColorStop(.28,water); depth.addColorStop(.68,'#176f87'); depth.addColorStop(1,'#104d6a');
  // The two water lanes converge at the distant horizon and widen toward the foreground.
  context.fillStyle = depth; context.beginPath(); context.moveTo(195,145); context.lineTo(345,145); context.bezierCurveTo(405,410,520,730,620,960); context.lineTo(-80,960); context.bezierCurveTo(20,730,135,410,195,145); context.closePath(); context.fill();
  const leftDepth = context.createLinearGradient(0,150,0,960); leftDepth.addColorStop(0,'rgba(153,237,222,.12)'); leftDepth.addColorStop(1,'rgba(3,45,72,.22)');
  context.fillStyle=leftDepth;context.beginPath();context.moveTo(195,145);context.lineTo(264,145);context.bezierCurveTo(250,430,235,700,245,960);context.lineTo(-80,960);context.bezierCurveTo(20,730,135,410,195,145);context.closePath();context.fill();
  context.fillStyle='rgba(89,211,211,.16)';context.beginPath();context.moveTo(276,145);context.lineTo(345,145);context.bezierCurveTo(405,410,520,730,620,960);context.lineTo(295,960);context.bezierCurveTo(305,700,290,430,276,145);context.closePath();context.fill();
  // Central submerged ridge separates the two swimming lanes.
  context.fillStyle=world.scene==='Laguna de juncos'?'#507a54':'#467b5d';context.beginPath();context.moveTo(264,145);context.lineTo(276,145);context.bezierCurveTo(290,430,305,700,295,960);context.lineTo(245,960);context.bezierCurveTo(235,700,250,430,264,145);context.closePath();context.fill();
  context.strokeStyle='rgba(226,255,239,.48)';context.lineWidth=4;context.beginPath();context.moveTo(195,145);context.bezierCurveTo(135,410,20,730,-80,960);context.moveTo(345,145);context.bezierCurveTo(405,410,520,730,620,960);context.stroke();
  context.strokeStyle='rgba(229,255,242,.35)';context.lineWidth=3;context.beginPath();context.moveTo(264,145);context.bezierCurveTo(250,430,235,700,245,960);context.moveTo(276,145);context.bezierCurveTo(290,430,305,700,295,960);context.stroke();
  // Layered water-depth bands and ripples make distance readable in both channels.
  for(let row=0;row<17;row++){const y=175+row*46+((world.tick*.22)%46),depthT=(y-145)/815;for(let lane=0;lane<2;lane++){const x=laneCenter(lane,y),width=18+depthT*48;context.strokeStyle=row%2?'rgba(221,255,247,.22)':'rgba(4,66,88,.14)';context.lineWidth=2+depthT*2;context.beginPath();context.ellipse(x,y,width,4+depthT*7,0,0,Math.PI);context.stroke();}}
  // Reeds and low vegetation stay along the banks and the center ridge.
  const reedPositions=[24,54,84,114,426,456,486,516,264,276];
  context.strokeStyle=world.scene==='Estuario nocturno'?'#6a8f91':'#356b4b';context.lineWidth=3;
  reedPositions.forEach((x,index)=>{const y=225+(index*83)%690,h=15+(index%4)*7;context.beginPath();context.moveTo(x,y+12);context.lineTo(x+(index%2?7:-6),y-h);context.stroke();});
  if(world.scene==='Laguna de juncos'){context.strokeStyle='#315f48';context.lineWidth=4;for(let y=205;y<930;y+=74){context.beginPath();context.moveTo(265,y+14);context.lineTo(252,y-19);context.moveTo(275,y+14);context.lineTo(288,y-19);context.stroke();}}
}
function drawDam() {
  context.save();context.translate(dam.x,dam.y);
  context.strokeStyle='#75523a';context.lineWidth=18;context.lineCap='round';
  context.beginPath();context.moveTo(-94,0);context.lineTo(94,0);context.stroke();
  context.strokeStyle='#bd8a58';context.lineWidth=5;context.beginPath();context.moveTo(-90,-7);context.lineTo(90,-7);context.stroke();
  for(let x=-78;x<=78;x+=26){context.fillStyle='#d3a06a';context.fillRect(x-4,-13,8,26);}
  context.fillStyle='#fff9ed';context.font='800 14px Nunito';context.textAlign='center';context.fillText(`REPRESA ${Math.ceil(dam.health)}%`,0,-25);context.restore();
}
function drawHome(){context.fillStyle='#5a402f';context.beginPath();context.arc(home.x,home.y,home.radius,Math.PI,0);context.fill();context.fillStyle='#162e30';context.beginPath();context.arc(home.x,home.y+12,21,Math.PI,0);context.fill();context.fillStyle='#fff9ed';context.textAlign='center';context.font='bold 16px Nunito';context.fillText('CASA',home.x,home.y-58);}
function drawTrash(i){ context.save();context.translate(i.x,i.y); if(i.type==='can'){context.fillStyle='#f8f5e8';context.fillRect(-9,-13,18,26);context.fillStyle='#f66d57';context.fillRect(-10,-12,20,5);} if(i.type==='bottle'){context.fillStyle='#d6f1e7';context.fillRect(-8,-10,16,24);context.fillRect(-4,-17,8,8);} if(i.type==='bag'||i.type==='plastic'){context.fillStyle='#8d7182';context.beginPath();context.arc(0,0,15,0,Math.PI*2);context.fill();}context.restore(); }
function drawShell(i){context.save();context.translate(i.x,i.y);context.fillStyle='#ffe6af';context.beginPath();context.arc(0,2,13,Math.PI,0);context.fill();context.strokeStyle='#e59768';context.lineWidth=2;for(let x=-8;x<=8;x+=8){context.beginPath();context.moveTo(0,1);context.lineTo(x,-10);context.stroke();}context.restore();}
function drawEnemy(i){ context.save();context.translate(i.x,i.y); const bob=Math.sin(world.tick/12+i.wave)*4;
  if(i.kind==='gull'){context.translate(0,bob);context.fillStyle='#f5f2e8';context.beginPath();context.ellipse(0,0,18,10,0,0,Math.PI*2);context.fill();context.strokeStyle='#5d5576';context.lineWidth=6;context.beginPath();context.moveTo(-4,0);context.lineTo(-22,-10);context.moveTo(4,0);context.lineTo(22,-10);context.stroke();context.fillStyle='#f6bc48';context.fillRect(16,-2,10,4);}
  else if(i.kind==='crab'){context.fillStyle='#e96b52';context.beginPath();context.ellipse(0,2,21,14,0,0,Math.PI*2);context.fill();context.strokeStyle='#e96b52';context.lineWidth=4;for(let x=-14;x<=14;x+=9){context.beginPath();context.moveTo(x,8);context.lineTo(x+(x<0?-7:7),18);context.stroke();}}
  else if(i.kind==='eel'){context.rotate(bob*.04);context.strokeStyle='#334c55';context.lineWidth=12;context.lineCap='round';context.beginPath();context.moveTo(-18,0);context.quadraticCurveTo(0,-15,19,1);context.stroke();context.fillStyle='#f7d85d';context.beginPath();context.arc(18,1,5,0,Math.PI*2);context.fill();}
  else if(i.kind==='jellyfish'){context.fillStyle='#d98bc7';context.beginPath();context.arc(0,-4,16,Math.PI,0);context.fill();context.strokeStyle='#d98bc7';context.lineWidth=3;for(let x=-10;x<=10;x+=7){context.beginPath();context.moveTo(x,0);context.quadraticCurveTo(x+4,14,x,20);context.stroke();}}
  else if(i.kind==='beaver'){context.fillStyle='#76503b';context.beginPath();context.ellipse(0,0,25,15,0,0,Math.PI*2);context.fill();context.fillStyle='#efc687';context.fillRect(16,-4,8,10);}
  else {context.rotate(.25);context.strokeStyle='#795137';context.lineWidth=15;context.beginPath();context.moveTo(-25,0);context.lineTo(25,0);context.stroke();} context.restore(); }
function drawBonus(i){context.save();context.translate(i.x,i.y);context.fillStyle=i.kind==='branch'?'#745038':'#f66d57';context.beginPath();context.arc(0,0,16,0,Math.PI*2);context.fill();context.fillStyle='#fff9ed';context.font='bold 20px sans-serif';context.fillText(i.kind==='branch'?'➕':'♥',-10,7);context.restore();}
function drawOtter(){const {x,y,radius}=player;context.save();context.translate(x,y);if(player.invincible>0&&Math.floor(player.invincible/5)%2)context.globalAlpha=.45;context.fillStyle='#704a36';context.beginPath();context.ellipse(8,7,radius*1.35,radius*.78,0,0,Math.PI*2);context.fill();context.fillStyle='#8c6246';context.beginPath();context.arc(-13,-5,radius*.78,0,Math.PI*2);context.fill();context.fillStyle='#162e30';context.beginPath();context.arc(-22,-7,3.5,0,Math.PI*2);context.arc(-8,-7,3.5,0,Math.PI*2);context.fill();context.textAlign='center';context.textBaseline='bottom';context.font='800 15px Nunito';context.lineWidth=4;context.strokeStyle='#fff9ed';context.strokeText(world.otterName,0,-radius-12);context.fillStyle='#163e43';context.fillText(world.otterName,0,-radius-12);if(player.shield>0){context.strokeStyle='#ffe476';context.lineWidth=4;context.beginPath();context.arc(0,0,42,0,Math.PI*2);context.stroke();}context.restore();}
function movePlayer(){
  const speed=(world.difficulty==='Guardiana'?3.2:4)*(player.shield>0?1.08:1);
  if(player.laneCooldown>0)player.laneCooldown--;
  if(player.laneCooldown<=0){
    if((world.keys.ArrowLeft||world.keys.a)&&player.lane>0){player.lane=0;player.laneCooldown=12;}
    else if((world.keys.ArrowRight||world.keys.d)&&player.lane<1){player.lane=1;player.laneCooldown=12;}
  }
  if(world.keys.ArrowUp||world.keys.w)player.y-=speed;
  if(world.keys.ArrowDown||world.keys.s)player.y+=speed;
  player.y=Math.max(175,Math.min(910,player.y));
  const targetX=laneCenter(player.lane,player.y);player.x+=(targetX-player.x)*.28;
}
function hit(message){if(player.invincible>0||player.shield>0)return;player.health--;player.invincible=80;sound.play([[180,0,.17],[130,.1,.22]], 'sawtooth');updateHud(message);if(!player.health)endGame(`${world.otterName} necesita descansar. Usá Reiniciar para intentarlo de nuevo.`);}
function endGame(message){if(!world.playing)return;world.playing=false;sound.stopMusic();const statsKey='otter-rescue-stats';let stats={games:0,trash:0,shells:0};try{stats={...stats,...JSON.parse(localStorage.getItem(statsKey)||'{}')};}catch{}stats.games++;stats.trash+=player.collected;stats.shells+=player.shells;localStorage.setItem(statsKey,JSON.stringify(stats));const best=Math.max(highScore(),player.score);localStorage.setItem('otter-rescue-high-score',best);updateBest(best);updateHud(message);}
function finishMission(){const bonus=player.shells===shells.length?100:0;player.score+=bonus;sound.play([[523,0,.12],[659,.13,.12],[784,.26,.28]], 'triangle');hud.goal.textContent=bonus?'¡Colección completa! +100 puntos':'Volvé a explorar para encontrar las conchas';endGame(`¡Misión cumplida! ${bonus?'¡Bonus de exploradora!':`${world.otterName} volvió con su familia.`} 🦦`);}
function updateExplore(){
  const level=1+Math.floor(world.tick/720);
  if(level>world.level){world.level=level;enemies.push(roamingEnemy(enemies.length+level));sound.play([[330,0,.14],[440,.12,.16]], 'triangle');updateHud(`¡El humedal cambia! Nivel de desafío ${level}.`);}
  currents.forEach(c=>{if(distance(player,c)<c.radius){player.y+=c.dy;}});
  trash.forEach(i=>{if(!i.taken&&distance(player,i)<player.radius+i.radius){i.taken=true;player.collected++;player.score+=20;sound.play([[294,0,.09],[392,.08,.13]], 'sine');updateHud('¡Residuo rescatado! +20 puntos');}});
  shells.forEach(i=>{if(!i.taken&&distance(player,i)<player.radius+i.radius){i.taken=true;player.shells++;player.score+=15;sound.play([[659,0,.1],[880,.09,.16]], 'triangle');updateHud('¡Concha encontrada! +15 puntos');}});
  enemies.forEach(i=>{i.y+=Math.sin((world.tick+i.wave)/25)*.55;i.x=laneCenter(i.lane,i.y);if(distance(player,i)<player.radius+i.radius)hit('¡Un invasor te bloqueó el paso!');});
  if(player.collected===trash.length&&distance(player,home)<player.radius+home.radius)finishMission();
}
function updateDefence(){
  spawnDefence();
  enemies.forEach(i=>{
    i.y-=i.speed;i.x=laneCenter(i.lane,i.y);
    if(distance(player,i)<player.radius+i.radius){i.y=1040;player.score+=12;dam.branches++;sound.play([[440,0,.1],[587,.1,.14]], 'square');updateHud('¡Atajaste una amenaza! +12 puntos');}
    if(i.y<dam.y+18){i.y=1040;dam.health-=i.kind==='beaver'?18:11;sound.play([[160,0,.2]], 'sawtooth');updateHud('¡La represa recibió un golpe!');}
  });
  bonuses.forEach(i=>{
    i.y-=i.speed;i.x=laneCenter(i.lane,i.y);
    if(distance(player,i)<player.radius+i.radius){i.y=1040;if(i.kind==='branch'){dam.branches++;dam.health=Math.min(100,dam.health+12);player.score+=18;sound.play([[392,0,.1],[523,.1,.14]], 'triangle');updateHud('¡Rama entregada! Represa reparada.');}else{player.health=Math.min(3,player.health+1);player.shield=220;sound.play([[523,0,.1],[659,.1,.16]], 'sine');updateHud('¡Corazón de río! Escudo temporal.');}}
  });
  enemies=enemies.filter(i=>i.y>-60&&i.y<1020);bonuses=bonuses.filter(i=>i.y>-60&&i.y<1020);
  if(dam.health<=0)endGame('La represa cedió. Reuní ramas y atajá las amenazas antes de que lleguen al dique.');
}
function update(){if(!world.playing||world.paused)return;world.tick++;movePlayer();isDefence()?updateDefence():updateExplore();if(player.invincible>0)player.invincible--;if(player.shield>0)player.shield--;}
function render(){drawBackground();if(isDefence())drawDam();else{currents.forEach(c=>{context.strokeStyle='rgba(234,255,253,.8)';context.lineWidth=4;context.setLineDash([9,9]);context.beginPath();context.ellipse(c.x,c.y,c.radius,c.radius*.52,0,0,Math.PI*2);context.stroke();context.setLineDash([]);});drawHome();trash.filter(i=>!i.taken).forEach(drawTrash);shells.filter(i=>!i.taken).forEach(drawShell);}bonuses.forEach(drawBonus);enemies.forEach(drawEnemy);drawOtter();}
function loop(){render();update();animation=requestAnimationFrame(loop);} function beginGame(){sound.unlock();sound.play([[392,0,.1],[523,.1,.16]], 'triangle');cancelAnimationFrame(animation);resetGame();sound.sync();loop();}
function togglePause(){if(!world.playing)return;world.paused=!world.paused;sound.sync();sound.play(world.paused?[[330,0,.12]]:[[440,0,.12]], 'sine');pauseButton.textContent=world.paused?'▶ Reanudar':'Ⅱ Pausar';pauseButton.setAttribute('aria-pressed',String(world.paused));hud.message.textContent=world.paused?'Partida pausada.':'¡Seguimos!';}
function clearMovement(){['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].forEach(k=>world.keys[k]=false);}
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
window.addEventListener('keydown',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;if(k==='p'&&!e.repeat){togglePause();e.preventDefault();}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(k)){world.keys[k]=true;e.preventDefault();}});window.addEventListener('keyup',e=>world.keys[e.key.length===1?e.key.toLowerCase():e.key]=false);window.addEventListener('blur',clearMovement);

pauseButton.addEventListener('click',togglePause);$('#restart-game').addEventListener('click',beginGame);$('#start-game').addEventListener('click',()=>{readyModal.close();beginGame();});gameForm.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(gameForm);world.otterName=String(f.get('otterName')||'').trim()||'Nala';localStorage.setItem('otter-rescue-name',world.otterName);otterNameInput.value=world.otterName;$('#game-title').textContent=`Guiá a ${world.otterName} a casa`;$('#ready-title').textContent=`${world.otterName}, ¡a explorar!`;world.mode=f.get('mode');world.difficulty=f.get('difficulty');world.scene=f.get('scene');hud.summary.textContent=`${world.otterName} · ${world.mode}, ${world.scene}. Dificultad inicial: ${world.difficulty}; el desafío aumenta con el tiempo.`;game.hidden=false;modal.close();game.scrollIntoView({behavior:'smooth',block:'start'});game.focus({preventScroll:true});resetGame();render();readyModal.showModal?.();});updateBest();
soundToggle.addEventListener('click',()=>{sound.enabled=!sound.enabled;localStorage.setItem('otter-rescue-sound-enabled',sound.enabled);if(sound.enabled){sound.unlock();sound.play([[523,0,.1],[659,.1,.14]], 'triangle');}updateSoundControls();});
soundVolume.addEventListener('input',()=>{sound.volume=Number(soundVolume.value);localStorage.setItem('otter-rescue-sound-volume',sound.volume);updateSoundControls();});
$('#music-enabled').addEventListener('change',event=>{sound.musicEnabled=event.target.checked;localStorage.setItem('otter-rescue-music-enabled',sound.musicEnabled);sound.unlock();sound.sync();updateSoundControls();});
$('#music-volume').addEventListener('input',event=>{sound.musicVolume=Number(event.target.value);localStorage.setItem('otter-rescue-music-volume',sound.musicVolume);updateSoundControls();});
$('#effects-enabled').addEventListener('change',event=>{sound.enabled=event.target.checked;localStorage.setItem('otter-rescue-sound-enabled',sound.enabled);if(sound.enabled){sound.unlock();sound.play([[523,0,.1],[659,.1,.14]],'triangle');}updateSoundControls();});
$('#effects-volume').addEventListener('input',event=>{sound.volume=Number(event.target.value);localStorage.setItem('otter-rescue-sound-volume',sound.volume);updateSoundControls();});
$('.sound-preview').addEventListener('click',()=>{sound.unlock();sound.play([[523,0,.1],[659,.1,.14]],'triangle');});
document.querySelectorAll('button, [data-nav-modal]').forEach(button=>button.addEventListener('click',()=>{if(!button.closest('#sound-modal'))sound.play([[620,.05,.07]],'sine','effects',.7);}));
updateSoundControls();
