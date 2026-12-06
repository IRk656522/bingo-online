/* 大家來找碴：用亂數種子產生場景（同種子 → 同一張圖，連線時只要傳種子）
   spotScene(seed, level) → { bg, A:[items], B:[items], diffs:[{x,y,r,type}] }
   座標用「寬度=1」為單位，高度 0.75（4:3） */
const SPOT_H=0.75, SPOT_GRAY='🪨⚽🐑🎲🥚🛸🚓🌑⚓🫧🦈🐐🐄🏢🔭🛰️📚🐼🐧🦉🌙⭐🌕☁️';
const SPOT_THEMES=[
  { name:'公園', bg:'linear-gradient(#7dd3fc 0%,#bae6fd 45%,#86efac 46%,#4ade80 100%)', pool:'🌳🌲🌷🌻🌼🐕🐈🐦🦋🐝🚲🎈⚽🪁🧺🍎🐿️🦆🌸🍄🪨🐌🐞🌹' },
  { name:'海底', bg:'linear-gradient(#0ea5e9,#0c4a6e)', pool:'🐟🐠🐡🦈🐙🦀🐚🪸🐢🐳🦑🫧⚓🦐🐬🪼🌿💎🦞🐋' },
  { name:'餐桌', bg:'radial-gradient(circle at 50% 50%,#fef3c7,#fcd34d)', pool:'🍎🍌🍇🍉🍓🍰🧁🍩🍪🥐🍕🍔🍟🥤☕🍵🥛🍳🥕🥦🧀🥚🍋🍒🍑🥝' },
  { name:'太空', bg:'radial-gradient(circle at 30% 30%,#312e81,#020617)', pool:'🌙⭐🪐☄️🚀🛸👽🌍🛰️✨🌟🔭👾🌕🌑💫' },
  { name:'農場', bg:'linear-gradient(#bae6fd 0%,#e0f2fe 35%,#bef264 36%,#84cc16 100%)', pool:'🐄🐖🐑🐓🐤🐴🌾🚜🏠🌽🥕🥚🐐🦆🌻🐇🐕🪣🍎🐝' },
  { name:'城市', bg:'linear-gradient(#93c5fd 0%,#dbeafe 50%,#9ca3af 51%,#6b7280 100%)', pool:'🏢🏠🚗🚕🚌🚲🚦🌳🐕🏪🚓🎈🛵⛲🏫🚑🚒🐈🏬🌲' },
  { name:'玩具房', bg:'linear-gradient(#fbcfe8,#f9a8d4)', pool:'🧸🪀🎲🧩🪁🎨🖍️⚽🏀🎈🎁🚂🪆🤖🎮🛹🪃🎯🧃📚' },
];
function spotRng(seed){ let a=seed>>>0||1; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function spotScene(seed, level=1, nDiff=5){
  const R=spotRng(seed), pk=a=>a[Math.floor(R()*a.length)];
  const th=SPOT_THEMES[Math.floor(R()*SPOT_THEMES.length)];
  const em=window.Intl&&Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(th.pool),x=>x.segment) : th.pool.match(/\p{Extended_Pictographic}\ufe0f?/gu);
  const N=Math.min(30, 16+level*2), A=[];
  const free=(x,y,s,list)=>list.every(o=>Math.hypot(o.x-x,o.y-y)>(o.s+s)*0.5);
  for(let k=0;k<600 && A.length<N;k++){ const s=0.07+R()*0.07, x=s/2+R()*(1-s), y=s/2+R()*(SPOT_H-s); if(free(x,y,s,A)) A.push({e:pk(em),x,y,s,h:0,f:R()<0.5}); }
  const B=A.map(o=>({...o})), diffs=[], used=new Set();
  const types=['gone','swap','hue','size','add','gone','swap','hue','size'];
  for(let guard=0; diffs.length<nDiff && guard<200; guard++){ const type=types[Math.floor(R()*types.length)];
    if(type==='add'){ let ok=false; for(let k=0;k<200&&!ok;k++){ const s=0.08+R()*0.05, x=s/2+R()*(1-s), y=s/2+R()*(SPOT_H-s); if(free(x,y,s+0.03,B)&&free(x,y,s+0.03,diffs.map(d=>({x:d.x,y:d.y,s:d.r*2})))){ B.push({e:pk(em),x,y,s,h:0,f:R()<0.5}); diffs.push({x,y,r:Math.max(0.065,s*0.7),type}); ok=true; } } continue; }
    const cand=A.map((o,i)=>i).filter(i=>!used.has(i) && A[i].s>0.085 && !(type==='hue'&&SPOT_GRAY.includes(A[i].e))); if(!cand.length) break; const i=cand[Math.floor(R()*cand.length)], o=B[i];
    if(type==='gone') o.gone=true;
    else if(type==='swap'){ let e=o.e; for(let k=0;k<20&&e===o.e;k++) e=pk(em); if(e===o.e) continue; o.e=e; }
    else if(type==='hue') o.h=120+Math.floor(R()*120);
    else if(type==='size') o.s*= R()<0.5?1.55:0.6;
    used.add(i); diffs.push({x:o.x,y:o.y,r:Math.max(0.065,A[i].s*0.7),type}); }
  return { theme:th.name, bg:th.bg, A, B:B.filter(o=>!o.gone), diffs };
}
/* 畫一張圖到 el（div）；回傳 {mark(i,color), hint(i), xy(evt)→[x,y]} */
function spotPanel(el, sc, which){
  el.className='spotP'; el.style.background=sc.bg; el.innerHTML='';
  const items=which==='A'?sc.A:sc.B, spans=items.map(o=>{ const d=document.createElement('span'); d.textContent=o.e;
    d.style.cssText=`left:${o.x*100}%;top:${o.y/SPOT_H*100}%;transform:translate(-50%,-50%)${o.f?' scaleX(-1)':''};${o.h?`filter:hue-rotate(${o.h}deg) saturate(1.6);`:''}`; d._s=o.s; el.appendChild(d); return d; });
  const fit=()=>{ const w=el.clientWidth; for(const d of spans) d.style.fontSize=(d._s*w)+'px'; for(const m of el.querySelectorAll('.spotM')) m._fit&&m._fit(w); };
  fit(); if(window.ResizeObserver) new ResizeObserver(fit).observe(el);
  const ring=(d,cls,color)=>{ const m=document.createElement('div'); m.className='spotM '+cls; m.style.left=d.x*100+'%'; m.style.top=d.y/SPOT_H*100+'%'; if(color) m.style.borderColor=color;
    m._fit=w=>{ m.style.width=m.style.height=d.r*2*w+'px'; }; m._fit(el.clientWidth); el.appendChild(m); return m; };
  return { el,
    mark(i,color){ if(el.querySelector(`.spotM[data-i="${i}"]`)) return; const m=ring(sc.diffs[i],'ok',color); m.dataset.i=i; },
    hint(i){ const m=ring(sc.diffs[i],'hint'); setTimeout(()=>m.remove(),2500); },
    miss(x,y){ const m=document.createElement('div'); m.className='spotX'; m.textContent='❌'; m.style.left=x*100+'%'; m.style.top=y/SPOT_H*100+'%'; el.appendChild(m); setTimeout(()=>m.remove(),700); },
    xy(e){ const r=el.getBoundingClientRect(), t=e.changedTouches?e.changedTouches[0]:e; return [(t.clientX-r.left)/r.width, (t.clientY-r.top)/r.width]; } };
}
function spotHit(sc, x, y, foundSet){ let best=-1, bd=1e9; sc.diffs.forEach((d,i)=>{ if(foundSet.has(i)) return; const dd=Math.hypot(d.x-x,d.y-y); if(dd<d.r+0.02 && dd<bd){ bd=dd; best=i; } }); return best; }
(function(){ const st=document.createElement('style'); st.textContent=`
.spotP{position:relative;width:100%;aspect-ratio:4/3;border-radius:14px;overflow:hidden;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;box-shadow:0 2px 8px #0006;cursor:pointer}
.spotP span{position:absolute;line-height:1;pointer-events:none}
.spotM{position:absolute;transform:translate(-50%,-50%);border:4px solid #22c55e;border-radius:50%;pointer-events:none;box-shadow:0 0 0 2px #fff8}
.spotM.hint{border-color:#facc15;border-style:dashed;animation:spotPulse .5s infinite alternate}
@keyframes spotPulse{from{opacity:.4}to{opacity:1}}
.spotX{position:absolute;transform:translate(-50%,-50%);font-size:26px;pointer-events:none;animation:spotFade .7s forwards}
@keyframes spotFade{to{opacity:0;transform:translate(-50%,-90%)}}
.spotWrap{display:grid;gap:8px} @media (min-width:760px){ .spotWrap{grid-template-columns:1fr 1fr} }
.spotDots{display:flex;gap:6px;justify-content:center;font-size:20px;margin:6px 0}`; document.head.appendChild(st); })();
