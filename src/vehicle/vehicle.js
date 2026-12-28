'use strict';
/* Vehicle system: arcade bicycle-ish model + enter/exit state machine.
   Interface: step(state,input,dt,opts) ; enter/exit handled by game.js
   using XIFAN.Vehicle.doorPoint(carPos,heading,side). */
window.XIFAN = window.XIFAN || {};
XIFAN.Vehicle = {
  step(u,input,dt,opts){
    const M=XIFAN.Math;
    const boost=opts.boost&&input.y>0;
    const maxF=boost?52:38, maxR=-13;
    if(input.y>0)u.speed+=(boost?26:17)*dt*(1-Math.max(0,u.speed)/ (maxF*1.25));
    else if(input.y<0)u.speed-=(u.speed>1?34:13)*dt;
    else u.speed-=u.speed*dt*.55;               // rolling drag
    if(opts.handbrake)u.speed-=u.speed*dt*3.2;  // handbrake slide
    u.speed=M.clamp(u.speed,maxR,maxF);
    const steer=M.clamp(input.x*opts.sens+(opts.gyroSteer||0)*opts.sens,-1.4,1.4);
    u.steer=M.damp(u.steer,steer,9,dt);
    if(Math.abs(u.speed)>.4){
      // less twitch at speed, tighter at parking speed
      const grip=M.clamp(Math.abs(u.speed)/14,.25,1.15)/(1+Math.abs(u.speed)*.012);
      u.heading-=u.steer*dt*grip*Math.sign(u.speed)*1.55;
    }
    u.boost=boost;
    return u;
  },
  doorPoint(pos,heading,side){ // side: -1 left, +1 right
    return {x:pos.x+Math.cos(heading)*2.4*side, z:pos.z-Math.sin(heading)*2.4*side};
  }
};
