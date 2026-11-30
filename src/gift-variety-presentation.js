// Presentation clocks and exact before/after accounting for the isolated lab.
// Variety awards immediately, so original-game projection helpers must not run.
export const VARIETY_REVEAL_MS=1300;
export const VARIETY_MANUAL_PICK_MS=2800;
export const VARIETY_AUTO_PICK_MS=2600;
export const VARIETY_CASH_BANK_MS=620;
export const VARIETY_MULTIPLIER_BANK_MS=720;

// Historical shots saved only openedAt. Never retime those records when the
// current opening changes; newly created shots persist all three exact clocks.
const LEGACY_REVEAL_MS=1000,LEGACY_MANUAL_PICK_MS=2500,LEGACY_AUTO_PICK_MS=2300;
const BANK_SETTLE_MS=180,FINALE_MS=2800;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const clock=value=>typeof value==='number'&&Number.isFinite(value);

/** Old saved shots retain openedAt; active flights may supply explicit clocks. */
export function varietyPresentationShot(shot){
 if(!shot)return null;
 const startAt=clock(shot.startAt)?shot.startAt:clock(shot.openedAt)?shot.openedAt:null;
 if(startAt===null)return null;
 return {...shot,startAt,
  revealAt:clock(shot.revealAt)?shot.revealAt:startAt+LEGACY_REVEAL_MS,
  finishAt:clock(shot.finishAt)?shot.finishAt:startAt+(shot.automatic?LEGACY_AUTO_PICK_MS:LEGACY_MANUAL_PICK_MS)};
}

function integer(value,fallback){
 const number=value==null?fallback:Number(value);
 if(!Number.isSafeInteger(number))throw RangeError('Presentation amounts must be exact safe integers.');
 return number;
}
function roundAccounting(round){
 const multiplier=integer(round?.multiplier,1),cash=integer(round?.cashCents,0);
 return {total:integer(cash*multiplier,0),multiplier};
}

/** Exact numbers remain stationary until their collection contact; no count-up. */
export function varietyTotalFlow(round,flight,time,{reduced=false}={}){
 const current=roundAccounting(round),shot=varietyPresentationShot(flight??round?.opened?.at(-1));
 const idle={...current,fitTotal:current.total,before:current.total,after:current.total,
  kind:'',pending:false,active:false,impact:0,spark:0,tokens:[]};
 if(!shot||!clock(time))return idle;
 const before=integer(shot.totalBefore,current.total),after=integer(shot.totalAfter,current.total);
 const priorMultiplier=integer(shot.multiplierBefore,current.multiplier),afterMultiplier=integer(shot.multiplierAfter,current.multiplier);
 if(time<shot.revealAt)return {...idle,total:before,multiplier:priorMultiplier,fitTotal:before,before,after};
 const kind=shot.prize?.kind;
 const settled={...idle,total:after,multiplier:afterMultiplier,fitTotal:after,before,after};
 if(!['cash','multiply'].includes(kind))return settled;
 const age=time-shot.revealAt,land=kind==='cash'?VARIETY_CASH_BANK_MS:VARIETY_MULTIPLIER_BANK_MS;
 const eligible=kind==='multiply'||before!==after,pending=eligible&&age<land,active=eligible&&age<land+BANK_SETTLE_MS;
 const impact=!reduced&&eligible&&age>=land?1-smooth((age-land)/BANK_SETTLE_MS):0;
 const tokens=[];
 if(!reduced&&active){
  for(let i=0;i<(kind==='cash'?2:1);i++){
   const start=kind==='cash'?250+i*50:310,end=kind==='cash'?land-(1-i)*50:land,t=(age-start)/(end-start);
   if(t<=0||t>=1)continue;
   const point=progress=>{const u=smooth(progress);return {x:Math.round(60+266*u),y:Math.round(5+13*smooth((u-.72)/.28))};};
   const opacity=smooth(t/.1);
   tokens.push({...point(t),opacity,trail:[.065,.13].map((lag,index)=>({...point(t-lag),opacity:t>lag?opacity*(.32-index*.12):0}))});
  }
 }
 return {...settled,kind,total:pending?before:after,multiplier:pending?priorMultiplier:afterMultiplier,
  pending,active,impact,spark:!reduced&&eligible&&age>land&&age<land+BANK_SETTLE_MS?Math.sin(Math.PI*(age-land)/BANK_SETTLE_MS):0,tokens};
}

/** The last committed shot owns the finish clock, including after a reload. */
export function varietyFinalePresentation(round,flight,time,{reduced=false}={}){
 const idle={at:null,age:0,visible:false,active:false,boardOpacity:1,contentOpacity:0,contentY:0,crestY:0,crestScale:1,glints:[]};
 if(round?.completedAt==null||!clock(time))return idle;
 const last=round.opened?.at(-1),shot=varietyPresentationShot(flight&&(!last||flight.id===last.id)?flight:last);
 if(!shot)return idle;
 const at=shot.finishAt,age=time-at,visible=age>=0;
 const boardOpacity=reduced?(visible?.11:1):1-.89*smooth((age+180)/360);
 const crest=reduced||!visible?0:age<220?smooth(age/220):1-smooth((age-220)/300);
 const glints=[];
 const rows=shot.rowsAfter??round.rows,cols=shot.colsAfter??round.cols;
 const [row,col]=String(shot.cell??'').split(':').map(Number);
 if(!reduced&&age>=-280&&age<0&&Number.isInteger(rows)&&rows>0&&Number.isInteger(cols)&&cols>0&&
  /^\d+:\d+$/.test(String(shot.cell))&&row>=0&&row<rows&&col>=0&&col<cols){
  const x0=12+(col+.5)*396/cols,y0=16+(row+.46)*326/rows;
  for(let i=0;i<3;i++){
   const t=(age+280-i*45)/(280-i*45);if(t<=0||t>=1)continue;
   const u=smooth(t);
   glints.push({x:x0+(210-x0)*u,y:y0+(150-y0)*u-18*Math.sin(Math.PI*t),
    opacity:smooth(t/.15)*(1-smooth((t-.8)/.2)),size:i===0?6:4});
  }
 }
 return {at,age,visible,active:!reduced&&age>=-280&&age<FINALE_MS,boardOpacity,
  contentOpacity:visible?(reduced?1:smooth(age/180)):0,
  contentY:reduced?0:8*(1-smooth(age/300)),crestY:crest?-3*crest:0,crestScale:1+.1*crest,glints};
}
