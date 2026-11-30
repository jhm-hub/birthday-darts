import {VARIETY_BONUS_BEATS} from './gift-variety-bonus-timing.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(from,to,p)=>from+(to-from)*p;
const clock=value=>typeof value==='number'&&Number.isFinite(value);
const dimension=value=>Number.isInteger(value)&&value>=3&&value<=5?value:3;
const pixelSize=(rows,cols)=>Math.max(3,Math.min(4,Math.round(Math.min(396/dimension(cols),326/dimension(rows))/24)));
const calm=()=>({active:false,glow:0,glints:[]});
const resting=()=>({...calm(),scale:1});

export const VARIETY_SUSPENSE_START_MS=840;
export const VARIETY_SUSPENSE_HOLD_MS=80;
export const VARIETY_PAYOFF_END_MS=840;

/**
 * Selected-cell decoration only. x/y are glint centres in local percentages;
 * size is logical pixels in the unscaled 420 × 460 overlay. Render below text.
 * This function deliberately never reads prize, totals, or future dimensions.
 */
export function varietySuspenseMotion(flight,time,{reduced=false,rows=3,cols=3}={}){
 if(reduced||!flight||!clock(time)||!clock(flight.startAt)||!clock(flight.revealAt))return calm();
 const start=flight.startAt+VARIETY_SUSPENSE_START_MS,hold=flight.revealAt-VARIETY_SUSPENSE_HOLD_MS;
 // Very old short flights have no safe space after the lid. Never anticipate
 // earlier than its disappearance just to fit a restored legacy clock.
 if(hold<=start||time<start||time>=flight.revealAt)return calm();
 const span=hold-start,build=clamp((time-start)/span),glow=.64*smooth(build);
 const result={active:true,glow,glints:[]};
 if(time>=hold)return result; // The final breath is still, with no flashing.
 const size=Math.max(2,pixelSize(rows,cols)-1);
 const directions=[[-1,-1],[1,-1],[-1,1],[1,1]];
 result.glints=directions.flatMap(([dx,dy],index)=>{
  const t=(time-start-index*.1*span)/(.6*span);
  if(t<=0||t>=1)return [];
  const inward=smooth(t);
  return [{x:50+dx*mix(39,11,inward),y:45+dy*mix(27,8,inward),
   opacity:.76*Math.sin(Math.PI*t)**2,size,color:index%2?'#ffc6dd':'#ffe8b1'}];
 });
 return result;
}

function crest(age,peak,rise,fall){
 return age<peak?smooth((age-(peak-rise))/rise):1-smooth((age-peak)/fall);
}

/**
 * Only multiply/chain receive this extra payoff, after the visible reveal.
 * scale is an absolute prize scale, not a multiplier: use it instead of, or
 * take Math.max with, the ordinary prize pop so the total stays at most 1.08.
 * Glints use the same percentage-centre / logical-pixel convention as above.
 */
export function varietyPayoffMotion(flight,time,{reduced=false,rows=3,cols=3}={}){
 if(reduced||!flight||!clock(time)||!clock(flight.revealAt)||time<flight.revealAt)return resting();
 const age=time-flight.revealAt;
 if(age>=VARIETY_PAYOFF_END_MS)return resting();
 const kind=flight.prize?.kind;
 if(kind!=='multiply'&&kind!=='chain')return resting();
 const {impact,burstEcho}=VARIETY_BONUS_BEATS[kind];
 const primary=crest(age,impact,impact,180),secondary=crest(age,burstEcho,90,230);
 const glow=Math.max(.88*crest(age,impact,impact,310),.58*crest(age,burstEcho,90,VARIETY_PAYOFF_END_MS-burstEcho));
 const scale=1+Math.max(.08*primary,.035*secondary),size=pixelSize(rows,cols);
 const colors=kind==='multiply'?['#e1baff','#ffe9ba']:['#b6ffe1','#fff0bd'];
 const glints=[];
 for(let wave=0;wave<2;wave++){
  const contact=wave?burstEcho:impact,start=contact-(wave?90:100),end=wave?VARIETY_PAYOFF_END_MS:570;
  const t=(age-start)/(end-start);
  if(t<=0||t>=1)continue;
  const travel=smooth(t),opacity=crest(age,contact,contact-start,end-contact);
  for(const [index,[dx,dy]] of [[-1,-1],[1,-1],[-1,1],[1,1]].entries()){
   // Both waves travel in the upper/lower gutters, leaving the central amount
   // and its small detail line unobstructed, even on a dense 5 × 5 board.
   glints.push({x:50+dx*mix(wave?28:26,wave?41:38,travel),
    y:46+dy*mix(wave?26:25,wave?35:33,travel),opacity:opacity*(wave?.8:1),
    size:wave?Math.max(2,size-1):size,color:colors[(index+wave)%2]});
  }
 }
 return {active:true,glow,scale,glints};
}
