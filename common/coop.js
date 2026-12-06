/* 合作小遊戲共用框架：大家圍著同一支手機一起玩
   coopGame({ id, title, icon, rule, lives=5, heart='❤️', needMulti,
     init(G), update(G,dt), draw(g,G), down(G,id,x,y), move(G,id,x,y,px,py), up(G,id,x,y), hud?(G) })
   G：W,H 畫布大小、diff 0~2、lv 難度倍率、t 經過秒數、score、lives、touches{id:{x,y}}
      G.add(n,x,y) 加分、G.hurt(x,y,msg) 扣血、G.float(x,y,txt,color)、G.burst(x,y,colors,n)、G.snd(freq,dur,type)、G.end(msg) */
function coopGame(C){
  const $=id=>document.getElementById(id);
  document.title=C.title;
  document.body.innerHTML=`<div class="wrap">
  <div class="topnav"><a href="../">← 遊戲選單</a></div>
  <h1 class="gh"><img src="../img/icons/${C.id}.webp" alt="" onerror="this.replaceWith('${C.icon}')"> ${C.title}</h1>
  <div class="card" id="setup">
    <p class="center" style="line-height:1.75">📱 大家圍著<b>同一支手機</b>一起玩！<br>${C.rule}</p>
    ${C.needMulti?'<p class="center muted">這個遊戲需要好幾根手指同時按，請用手機玩</p>':''}
    <div class="lv" id="lv"><button data-l="0">😊 輕鬆</button><button data-l="1" class="on">😐 普通</button><button data-l="2">😈 瘋狂</button></div>
    <button id="go">▶ 開始</button>
    <div class="center muted" id="best" style="margin-top:8px"></div>
  </div>
  <div id="play" class="hidden"><div class="stage"><canvas class="cv"></canvas><div class="hud"><span id="hp"></span><span id="mid"></span><span>⭐ <span id="sc">0</span></span></div><div class="over hidden" id="over"></div></div></div>
  </div>`;
  const st=document.createElement('style'); st.textContent=`body{overscroll-behavior:none}
  .stage{position:relative} canvas.cv{width:100%;height:min(70vh,640px);display:block;border-radius:16px;background:#0b1220;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
  .hud{position:absolute;left:10px;right:10px;top:8px;display:flex;justify-content:space-between;align-items:center;font-size:19px;font-weight:900;pointer-events:none;text-shadow:0 2px 3px #000}
  #mid{font-size:15px;color:#facc15}
  .over{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,.65);border-radius:16px;text-align:center;padding:20px;gap:6px}
  .over b{font-size:60px;color:#facc15} .over button{width:auto;padding:12px 26px;margin:0}
  .lv{display:grid;grid-template-columns:repeat(3,1fr);gap:8px} .lv button{margin:0;background:#334155} .lv button.on{background:var(--accent)}`;
  document.head.appendChild(st);
  const cv=document.querySelector('canvas.cv'), g=cv.getContext('2d');
  let diff=1, running=false, last=0, loop=false, G=null, DPR=1;
  const bestKey=()=>C.id+'Best'+diff, best=()=>{ try{ return +localStorage.getItem(bestKey())||0; }catch(e){ return 0; } };
  const showBest=()=>{ $('best').textContent=`最高紀錄（這個難度）：${best()} 分`; }; showBest();
  $('lv').querySelectorAll('button').forEach(b=>b.onclick=()=>{ diff=+b.dataset.l; $('lv').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); showBest(); });
  let ac; const snd=(f,d=.07,type='triangle',vol=.09)=>{ try{ ac=ac||new (window.AudioContext||window.webkitAudioContext)(); const o=ac.createOscillator(), v=ac.createGain(); o.type=type; o.frequency.value=f; o.connect(v); v.connect(ac.destination); v.gain.setValueAtTime(vol,ac.currentTime); v.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d); o.start(); o.stop(ac.currentTime+d); }catch(e){} };
  const lives0=C.lives||5, heart=C.heart||'❤️', empty=C.emptyHeart||'🖤';
  function resize(){ DPR=window.devicePixelRatio||1; const r=cv.getBoundingClientRect(); cv.width=r.width*DPR; cv.height=r.height*DPR; g.setTransform(DPR,0,0,DPR,0,0); if(G){ G.W=r.width; G.H=r.height; } }
  addEventListener('resize',()=>{ if(!$('play').classList.contains('hidden')) resize(); });
  function hud(){ $('hp').textContent=heart.repeat(Math.max(0,G.lives))+empty.repeat(Math.max(0,lives0-G.lives)); $('sc').textContent=G.score; $('mid').textContent=C.hud?C.hud(G):''; }
  function newG(){ const r=cv.getBoundingClientRect();
    G={ W:r.width, H:r.height, diff, lv:[0.75,1,1.35][diff], t:0, score:0, lives:lives0, touches:{}, parts:[], floats:[], dead:false,
      snd, add(n,x,y){ G.score+=n; if(x!=null) G.float(x,y,(n>0?'+':'')+n,'#fde047'); hud(); },
      hurt(x,y,msg){ if(G.dead) return; G.lives--; snd(110,.3,'sawtooth'); if(navigator.vibrate) navigator.vibrate(120); if(x!=null) G.float(x,y,msg||'-❤️','#f87171'); G.flash=0.25; hud(); if(G.lives<=0) G.end(); },
      float(x,y,t,c){ G.floats.push({x,y,t,c:c||'#fff',life:0.9}); },
      burst(x,y,cols,n=14){ for(let i=0;i<n;i++) G.parts.push({x,y,vx:(Math.random()-.5)*420,vy:(Math.random()-.5)*420,life:0.5,c:cols[i%cols.length]}); },
      end(msg){ if(G.dead) return; G.dead=true; running=false; const b=best(); try{ if(G.score>b) localStorage.setItem(bestKey(),G.score); }catch(e){}
        $('over').classList.remove('hidden'); $('over').innerHTML=`<div style="font-size:18px">${msg||'團隊得分'}</div><b>${G.score}</b><div>${G.score>b?'🎉 新紀錄！':'最高紀錄 '+b+' 分'}</div><div style="display:flex;gap:10px;margin-top:6px"><button id="again">▶ 再一場</button><button class="secondary" id="home">⚙ 換難度</button></div>`;
        $('again').onclick=start; $('home').onclick=()=>{ $('play').classList.add('hidden'); $('setup').classList.remove('hidden'); showBest(); }; } };
    return G; }
  function frame(t){ const dt=Math.min(0.05,(t-last)/1000); last=t;
    if(G){ if(running){ G.t+=dt; C.update(G,dt); }
      g.clearRect(0,0,G.W,G.H); g.textAlign='center'; g.textBaseline='middle'; C.draw(g,G);
      for(const p of G.parts){ p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=500*dt; g.globalAlpha=Math.max(0,p.life*2); g.fillStyle=p.c; g.fillRect(p.x-2,p.y-2,5,5); } g.globalAlpha=1; G.parts=G.parts.filter(p=>p.life>0);
      for(const f of G.floats){ f.life-=dt; f.y-=45*dt; g.globalAlpha=Math.max(0,Math.min(1,f.life*1.5)); g.font='bold 22px sans-serif'; g.lineWidth=4; g.strokeStyle='#000'; g.strokeText(f.t,f.x,f.y); g.fillStyle=f.c; g.fillText(f.t,f.x,f.y); } g.globalAlpha=1; G.floats=G.floats.filter(f=>f.life>0);
      if(G.flash>0){ G.flash-=dt; g.fillStyle=`rgba(239,68,68,${G.flash})`; g.fillRect(0,0,G.W,G.H); }
      if(running) hud(); }
    requestAnimationFrame(frame); }
  const pos=t=>{ const r=cv.getBoundingClientRect(); return [t.clientX-r.left, t.clientY-r.top]; };
  cv.addEventListener('touchstart',e=>{ e.preventDefault(); if(!running) return; for(const t of e.changedTouches){ const [x,y]=pos(t), id='t'+t.identifier; G.touches[id]={x,y}; C.down&&C.down(G,id,x,y); } },{passive:false});
  cv.addEventListener('touchmove',e=>{ e.preventDefault(); if(!running) return; for(const t of e.changedTouches){ const [x,y]=pos(t), id='t'+t.identifier, p=G.touches[id]; if(!p) continue; C.move&&C.move(G,id,x,y,p.x,p.y); p.x=x; p.y=y; } },{passive:false});
  const tend=e=>{ e.preventDefault(); for(const t of e.changedTouches){ const id='t'+t.identifier, p=G&&G.touches[id]; if(!p) continue; delete G.touches[id]; C.up&&C.up(G,id,p.x,p.y); } };
  cv.addEventListener('touchend',tend,{passive:false}); cv.addEventListener('touchcancel',tend,{passive:false});
  let md=false; cv.addEventListener('mousedown',e=>{ if(!running) return; md=true; const [x,y]=pos(e); G.touches.m={x,y}; C.down&&C.down(G,'m',x,y); });
  addEventListener('mousemove',e=>{ if(!md||!running) return; const [x,y]=pos(e), p=G.touches.m; if(!p) return; C.move&&C.move(G,'m',x,y,p.x,p.y); p.x=x; p.y=y; });
  addEventListener('mouseup',()=>{ if(!md) return; md=false; if(G&&G.touches.m){ const p=G.touches.m; delete G.touches.m; C.up&&C.up(G,'m',p.x,p.y); } });
  function start(){ resize(); newG(); resize(); $('over').classList.add('hidden'); C.init(G); hud(); running=true; if(!loop){ loop=true; last=performance.now(); requestAnimationFrame(frame); } }
  $('go').onclick=()=>{ $('setup').classList.add('hidden'); $('play').classList.remove('hidden'); start(); };
  window.__coop={ get G(){ return G; }, step(dt){ if(running){ G.t+=dt; C.update(G,dt); } } };   // 測試用
}
const dist=(ax,ay,bx,by)=>Math.hypot(ax-bx,ay-by);
const segDist=(ax,ay,bx,by,cx,cy)=>{ const dx=bx-ax, dy=by-ay, l=dx*dx+dy*dy||1; let t=((cx-ax)*dx+(cy-ay)*dy)/l; t=Math.max(0,Math.min(1,t)); return Math.hypot(ax+t*dx-cx, ay+t*dy-cy); };
const rand=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];
