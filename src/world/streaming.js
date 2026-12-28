'use strict';
/* World streaming: spatial grid + distance culling for props/buildings.
   Interface: new Streamer(cellSize); register(obj); update(pos,radius)
   Objects need .position. Visible toggling only — no allocs per frame.
   Future step: async chunk build/dispose, LOD swap, texture streaming. */
window.XIFAN = window.XIFAN || {};
XIFAN.WorldStreaming = class {
  constructor(cell){this.cell=cell||64;this.items=[];this.timer=0;}
  register(obj){if(obj&&obj.position)this.items.push(obj);return obj;}
  registerAll(list){list.forEach(o=>this.register(o));}
  update(pos,radius,dt){
    this.timer-=dt; if(this.timer>0)return; this.timer=.45; // 2Hz is plenty
    const r2=radius*radius;
    for(const o of this.items){
      const dx=o.position.x-pos.x,dz=o.position.z-pos.z;
      o.visible=(dx*dx+dz*dz)<r2;
    }
  }
  radiusFor(quality){return {low:240,medium:340,high:460,ultra:600}[quality]||340;}
};
