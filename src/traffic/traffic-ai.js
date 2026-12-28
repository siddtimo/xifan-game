'use strict';
/* Traffic AI: lane following with perception braking.
   Interface: decide(car, playerPos, dt) -> current speed.
   car.userData: {vertical,dir,speed,cur}. Future: signals, lane change, routes. */
window.XIFAN = window.XIFAN || {};
XIFAN.TrafficAI = {
  decide(c,playerPos,dt){
    const u=c.userData;
    const d2=XIFAN.Math.dist2(c.position,playerPos);
    const target=d2<110?2:u.speed; // brake when player is close ahead/around
    const cur=(u.cur===undefined?u.speed:u.cur);
    u.cur=cur+XIFAN.Math.clamp(target-cur,-dt*14,dt*6);
    return u.cur;
  },
  wrap(c,half){ // recycle at world edge instead of despawn
    if(Math.abs(c.position.x)>half+40)c.position.x*=-.96;
    if(Math.abs(c.position.z)>half+40)c.position.z*=-.96;
  }
};
