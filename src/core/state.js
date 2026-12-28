'use strict';
/* XIFAN core: shared namespace, math, event bus. Original code, no GTA assets. */
window.XIFAN = window.XIFAN || {};
XIFAN.Math = {
  clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
  lerp:(a,b,t)=>a+(b-a)*t,
  damp:(a,b,lambda,dt)=>a+(b-a)*(1-Math.exp(-lambda*dt)),
  angleDelta:(a,b)=>((b-a+Math.PI*3)%(Math.PI*2))-Math.PI,
  dist2:(a,b)=>{const dx=a.x-b.x,dz=a.z-b.z;return dx*dx+dz*dz;}
};
XIFAN.Events = (()=>{ const map={};
  return {
    on:(name,fn)=>{(map[name]=map[name]||[]).push(fn);},
    emit:(name,data)=>{(map[name]||[]).forEach(fn=>{try{fn(data);}catch(e){}});}
  };
})();
/* GameState shape (single source of truth, owned by game.js):
   { playing, paused, mode:'foot'|'car'|'enter'|'exit', money, hp, arm,
     wanted:0..5, wantedTimer, time:0..1439, quality, grade, effects,
     traffic, peds, gyro, sound, shadows, rain, cycle, minimap, mission } */
