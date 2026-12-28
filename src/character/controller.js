'use strict';
/* Character controller: pure movement integration (rendering stays in game.js).
   Interface: create() -> state; step(state, input, dt) mutates state.
   input: {x,y} camera-relative stick, sprint, jump. state: {heading,velX,velZ,vy,y,grounded,walkPhase,moving} */
window.XIFAN = window.XIFAN || {};
XIFAN.Character = {
  create:()=>({heading:0,velX:0,velZ:0,vy:0,y:0,grounded:true,walkPhase:0,moving:0}),
  step(st,input,camYaw,dt){
    const M=XIFAN.Math, mag=Math.min(1,Math.hypot(input.x,input.y));
    const maxSpeed=(input.sprint?9.5:5.2)*Math.max(.35,mag);
    let tx=0,tz=0;
    if(mag>.05){
      const target=camYaw+Math.atan2(input.x,input.y)+Math.PI;
      st.heading+=M.angleDelta(st.heading,target)*Math.min(1,dt*12);
      tx=Math.sin(st.heading)*maxSpeed; tz=Math.cos(st.heading)*maxSpeed;
    }
    // acceleration smoothing (snappy start, soft stop) — AAA feel, cheap
    const lambda=mag>.05?11:13;
    st.velX=M.damp(st.velX,tx,lambda,dt);
    st.velZ=M.damp(st.velZ,tz,lambda,dt);
    st.moving=M.damp(st.moving,mag>.05?1:0,10,dt);
    st.walkPhase+=dt*(input.sprint?13:9)*st.moving*Math.max(.4,mag);
    // jump + gravity
    if(input.jump&&st.grounded){st.vy=6.4;st.grounded=false;}
    if(!st.grounded){st.vy-=19*dt;st.y+=st.vy*dt;
      if(st.y<=0){st.y=0;st.vy=0;st.grounded=true;}}
    return st;
  }
};
