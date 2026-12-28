'use strict';
/* Wanted system: heat level, decay, police count.
   Interface: add(state,n), step(state,nearPolice,dt)->decayed?,
   policeCount(state). State fields: wanted, wantedTimer. */
window.XIFAN = window.XIFAN || {};
XIFAN.WantedSystem = {
  add(S,n){S.wanted=XIFAN.Math.clamp(S.wanted+n,0,5);S.wantedTimer=0;
    XIFAN.Events.emit('wanted:changed',S.wanted);return S.wanted;},
  policeCount(S,max){return S.wanted>0?Math.min(max,S.wanted+1):0;},
  step(S,nearPolice,dt){
    if(S.wanted<=0)return false;
    S.wantedTimer+=dt;
    if(!nearPolice&&S.wantedTimer>16){
      S.wanted--;S.wantedTimer=0;
      XIFAN.Events.emit('wanted:changed',S.wanted);return true;
    }
    return false;
  }
};
