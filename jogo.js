const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const speedEl = document.getElementById('speed');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const restartBtn = document.getElementById('restartBtn');

let w = canvas.width; let h = canvas.height;
let running = false; let lastTime = 0; let spawnTimer = 0; let score = 0;
let roadSpeed = 3; let obstacleFreq = 900; // ms

const player = {
  w: 48, h: 80,
  x: w/2 - 24, y: h - 120,
  speed: 6,
  color: '#ffdd57'
};

const obstacles = [];
// auto-avoid configuration
const AUTO_LANES = 3;
let autoAvoidEnabled = true;

function laneWidth() { return w / AUTO_LANES; }
function laneIndexForX(x, objW=0){
  const center = x + objW/2;
  return Math.max(0, Math.min(AUTO_LANES-1, Math.floor(center / laneWidth())));
}

function autoAvoid(dt){
  if(!autoAvoidEnabled) return;
  if(left || right) return; // manual override
  const pLane = laneIndexForX(player.x, player.w);
  // find nearest threat in same lane ahead of player
  let threat = null;
  for(const ob of obstacles){
    const oLane = laneIndexForX(ob.x, ob.w);
    if(oLane !== pLane) continue;
    // consider obstacles that are approaching (y < player.y + threshold)
    if(ob.y > -200 && ob.y < player.y + 200){
      if(!threat || ob.y > threat.y) threat = ob;
    }
  }
  if(!threat) return;

  // prefer left, then right — check if adjacent lane is clear near player
  const tryLane = (function(){
    for(const dir of [-1,1]){
      const cand = pLane + dir;
      if(cand < 0 || cand >= AUTO_LANES) continue;
      let blocked = false;
      for(const ob of obstacles){
        const oLane = laneIndexForX(ob.x, ob.w);
        if(oLane !== cand) continue;
        if(Math.abs(ob.y - player.y) < 220){ blocked = true; break; }
      }
      if(!blocked) return cand;
    }
    return null;
  })();

  if(tryLane === null) return;
  const targetX = tryLane * laneWidth() + (laneWidth() - player.w) / 2;
  const diff = targetX - player.x;
  const steerSpeed = player.speed * 1.2; // slightly faster steering
  if(Math.abs(diff) > 1){ player.x += Math.sign(diff) * steerSpeed * dt * 0.06; }
}

function resize() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.setTransform(ratio,0,0,ratio,0,0);
}

function spawnObstacle(){
  const lanes = 3;
  const laneWidth = w / lanes;
  const lane = Math.floor(Math.random()*lanes);
  const bw = laneWidth*0.7;
  const bx = lane*laneWidth + (laneWidth-bw)/2;
  obstacles.push({x:bx,y:-100,w:bw,h:80,color:'#e74c3c'});
}

function update(dt){
  if(!running) return;
  // move obstacles
  for(const ob of obstacles) ob.y += roadSpeed * dt * 0.06;
  // remove offscreen
  for(let i=obstacles.length-1;i>=0;i--) if(obstacles[i].y>h+200) obstacles.splice(i,1);
  // increase difficulty slowly
  score += dt * 0.01 * roadSpeed;
  roadSpeed += dt*0.0002; // gradual accelerate
  // spawn logic
  spawnTimer += dt;
  if(spawnTimer > obstacleFreq){ spawnObstacle(); spawnTimer = 0; if(obstacleFreq>450) obstacleFreq -= 10; }
  // collision
  for(const ob of obstacles){
    if(rectIntersect(player.x,player.y,player.w,player.h, ob.x,ob.y,ob.w,ob.h)){
      running = false; break;
    }
  }
}

function rectIntersect(x1,y1,w1,h1,x2,y2,w2,h2){
  return x1 < x2+w2 && x1+w1 > x2 && y1 < y2+h2 && y1+h1 > y2;
}

function draw(){
  // background
  ctx.clearRect(0,0,w,h);
  // draw road
  ctx.fillStyle = '#333';
  ctx.fillRect(40,0,w-80,h);
  // side grass
  ctx.fillStyle = '#123'; ctx.fillRect(0,0,40,h); ctx.fillRect(w-40,0,40,h);
  // center dashed lines
  ctx.strokeStyle = '#ddd'; ctx.lineWidth = 6; ctx.setLineDash([30,20]);
  ctx.beginPath(); ctx.moveTo(w/2,0); ctx.lineTo(w/2,h); ctx.stroke(); ctx.setLineDash([]);

  // obstacles
  for(const ob of obstacles){
    ctx.fillStyle = ob.color; ctx.fillRect(ob.x,ob.y,ob.w,ob.h);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(ob.x+4,ob.y+4,ob.w-8,ob.h-12);
  }

  // draw player
  ctx.fillStyle = player.color; ctx.fillRect(player.x,player.y,player.w,player.h);
  // simple windows
  ctx.fillStyle = '#3b3b3b'; ctx.fillRect(player.x+8,player.y+12,player.w-16,22);

  // UI overlays handled in HTML
}

function loop(ts){
  const dt = Math.min(60, ts - lastTime);
  lastTime = ts;
  update(dt);
  draw();
  scoreEl.textContent = Math.floor(score);
  speedEl.textContent = Math.round(roadSpeed*10)/10;
  if(running) requestAnimationFrame(loop);
}

// controls
let left=false,right=false;
window.addEventListener('keydown',e=>{ if(e.key==='ArrowLeft') left=true; if(e.key==='ArrowRight') right=true; });
window.addEventListener('keyup',e=>{ if(e.key==='ArrowLeft') left=false; if(e.key==='ArrowRight') right=false; });

function movePlayer(dt){
  if(left) player.x -= player.speed * dt*0.06;
  if(right) player.x += player.speed * dt*0.06;
  else autoAvoid(dt);
  // clamp
  player.x = Math.max(44, Math.min(w-player.w-44, player.x));
}

// integrate movement into update loop: override update to call movePlayer
const _update = update;
update = function(dt){ movePlayer(dt); _update(dt); };

// touch controls (tap left/right)
canvas.addEventListener('pointerdown', e=>{
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  if(x < rect.width/2) { left = true; setTimeout(()=>left=false,160); }
  else { right = true; setTimeout(()=>right=false,160); }
});

// buttons
startBtn.addEventListener('click', ()=>{ if(!running){ running=true; lastTime = performance.now(); requestAnimationFrame(loop); }});
pauseBtn.addEventListener('click', ()=>{ running = !running; if(running){ lastTime = performance.now(); requestAnimationFrame(loop); }});
restartBtn.addEventListener('click', ()=>{ resetGame(); draw(); });

function resetGame(){ obstacles.length=0; score=0; roadSpeed=3; obstacleFreq=900; spawnTimer=0; player.x = w/2 - player.w/2; running = true; lastTime = performance.now(); requestAnimationFrame(loop); }

// init
function init(){
  // adapt to container size
  const rect = canvas.getBoundingClientRect();
  w = Math.min(520, Math.max(320, rect.width || 480));
  h = Math.min(900, Math.max(480, rect.height || 720));
  player.y = h - 140; player.x = w/2 - player.w/2;
  resize(); draw();
}

window.addEventListener('resize', ()=>{ init(); });
init();
