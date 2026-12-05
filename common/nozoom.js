// 鎖定畫面，不讓手機雙指放大、雙擊放大（iPhone Safari 會忽略 viewport 設定，所以要用程式擋）
(function(){
  const stop=e=>e.preventDefault();
  ['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,stop,{passive:false}));
  document.addEventListener('touchmove',e=>{ if(e.touches.length>1) e.preventDefault(); },{passive:false});
  let last=0; document.addEventListener('touchend',e=>{ const now=Date.now(); if(now-last<300 && !e.target.closest('input,textarea,select')) e.preventDefault(); last=now; },{passive:false});
  document.addEventListener('wheel',e=>{ if(e.ctrlKey) e.preventDefault(); },{passive:false});
  document.addEventListener('keydown',e=>{ if((e.ctrlKey||e.metaKey) && ['+','-','=','0'].includes(e.key)) e.preventDefault(); });
})();
