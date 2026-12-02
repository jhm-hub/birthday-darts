import {holidayTheme} from './gift-hunt-holiday-art.js';
import {CANDY_LID_POP_MS} from './gift-unwrap-motion.js';

const clamp=x=>Math.max(0,Math.min(1,x));
// Zero velocity and acceleration at each material pose, without a spring loop.
const smooth=x=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10);};
const mix=(a,b,t)=>a+(b-a)*t;
const fade=(phase,start,end)=>smooth((phase-start)/(end-start));
const pulse=(phase,start,crest,end)=>phase<crest?fade(phase,start,crest):1-fade(phase,crest,end);
function curve(phase,keys){
 for(let i=1;i<keys.length;i++)if(phase<keys[i][0]){
  const [start,a]=keys[i-1],[end,b]=keys[i];return mix(a,b,fade(phase,start,end));
 }
 return keys.at(-1)[1];
}
export const HOLIDAY_SNOW_COUNT=10;

function idle(object){return {
 object,age:0,progress:0,phase:0,revealed:false,parcelOpacity:1,shake:0,
 bodyY:0,bodySX:1,bodySY:1,upperY:0,lowerY:0,upperTurn:0,lowerTurn:0,
 halvesOpacity:1,seamOpacity:1,glintOpacity:0,interiorOpacity:0,rimOpacity:0,
 latchY:0,latchTurn:0,latchOpacity:1,cuffY:0,cuffSX:1,cuffSY:1,cuffOpacity:1,
 mouthOpacity:0,toeY:0,toeTurn:0,surpriseY:0,surpriseScale:1,surpriseOpacity:0,
 glassOpacity:1,miniatureOpacity:1,baseOpacity:1,reflectionOpacity:1,reflectionX:0,globeGlowOpacity:0,
 snow:Array.from({length:HOLIDAY_SNOW_COUNT},()=>({x:0,y:0,opacity:0}))
};}
function settled(object){
 const pose={...idle(object),progress:1,phase:1,revealed:true,parcelOpacity:.34};
 if(object==='ornament')Object.assign(pose,{upperY:-4.8,lowerY:1.35,upperTurn:-1.4,lowerTurn:.35,
  seamOpacity:0,interiorOpacity:.85,rimOpacity:1,latchY:-1,latchOpacity:0});
 if(object==='stocking')Object.assign(pose,{cuffSX:1.01,mouthOpacity:.72,surpriseY:-9});
 if(object==='globe')Object.assign(pose,{glassOpacity:.5,miniatureOpacity:.16,reflectionOpacity:.45});
 return pose;
}

/** Pure material choreography on the existing committed shot clock. No reward
 * or board data is inspected. A reload/theme switch samples this same pose.
 * The opening impulse matches the existing pop; all props clear at revealAt.
 * Gift themes deliberately retain the original bow/lid choreography instead.
 */
export function holidayUnwrapMotion(themeId,flight,time,{opened=false,reduced=false,opening=false}={}){
 const object=holidayTheme(themeId).object,rest=idle(object);
 if(object==='gift')return rest;
 if(!flight||![time,flight.startAt,flight.revealAt,flight.finishAt].every(Number.isFinite)||flight.revealAt<=flight.startAt||flight.finishAt<=flight.revealAt)return opened?settled(object):rest;
 const {startAt,revealAt,finishAt}=flight;
 if(time<startAt)return rest;
 const done=settled(object);
 if(time>=finishAt)return done;
 const revealed=time>=revealAt;
 if(reduced)return revealed?done:rest;
 const duration=revealAt-startAt,age=time-startAt,progress=clamp(age/duration);
 // Pin the release to the current audio cue, then use the remainder of the
 // saved anticipation window. Manual/automatic picks keep their actual clocks.
 const popAt=Math.min(CANDY_LID_POP_MS,duration*.7);
 // A smooth time warp anchors the pop without a speed kink at that anchor.
 const offset=.52-popAt/duration;
 const phase=clamp(progress+offset*(age<=popAt?smooth(age/popAt):1-smooth((age-popAt)/(duration-popAt))));
 const quiet=opening ? .12 : .06,release=fade(time,revealAt,revealAt+180);
 const pose={...rest,age:Math.min(age,finishAt-startAt),progress,phase,revealed,parcelOpacity:mix(1,.34,release)};
 if(object==='ornament'){
  // One supported weight shift, the clasp lets go, then the lid lifts farther
  // than the lower cup. The inset and rims bridge the gap; nothing breaks away.
  Object.assign(pose,{
   shake:curve(phase,[[0,0],[quiet,0],[.23,-1.5],[.34,.9],[.46,-.12],[.52,0],[1,0]]),
   bodyY:curve(phase,[[0,0],[quiet,0],[.26,-.45],[.43,0],[1,0]]),
   latchY:curve(phase,[[0,0],[.37,0],[.51,-1.25],[.64,-1],[1,-1]]),
   latchTurn:curve(phase,[[0,0],[.37,0],[.49,6],[.65,0],[1,0]]),
   latchOpacity:1-fade(phase,.56,.72),seamOpacity:1-fade(phase,.51,.69),
   upperY:curve(phase,[[0,0],[.46,0],[.58,-1.4],[.82,-5.05],[1,-4.8]]),
   lowerY:curve(phase,[[0,0],[.5,0],[.66,.65],[.86,1.6],[1,1.35]]),
   upperTurn:curve(phase,[[0,0],[.51,0],[.81,-2],[1,-1.4]]),
   lowerTurn:curve(phase,[[0,0],[.54,0],[.85,.6],[1,.35]]),
   interiorOpacity:.85*fade(phase,.51,.74),rimOpacity:fade(phase,.53,.76),
   glintOpacity:.55*pulse(phase,.38,.52,.72)
  });
 }else if(object==='stocking'){
  // Body, neck and cuff share a single fabric transform. Only the small toe
  // patch lags behind: no floating cuff or separate fabric pieces.
  Object.assign(pose,{
   bodyY:curve(phase,[[0,0],[quiet,0],[.36,.8],[.65,-2.5],[.83,-.25],[1,0]]),
   bodySX:curve(phase,[[0,1],[quiet,1],[.4,1.035],[.64,.985],[.85,1.006],[1,1]]),
   bodySY:curve(phase,[[0,1],[quiet,1],[.4,.94],[.64,1.035],[.85,.99],[1,1]]),
   cuffSX:curve(phase,[[0,1],[.34,1],[.64,1.04],[1,1.01]]),
   cuffSY:curve(phase,[[0,1],[.34,1],[.6,.98],[1,1]]),
   mouthOpacity:.72*fade(phase,.43,.7),
   toeY:curve(phase,[[0,0],[.18,0],[.42,.2],[.7,-.45],[.86,.12],[1,0]]),
   toeTurn:curve(phase,[[0,0],[.18,0],[.42,1],[.7,-1.1],[.86,.25],[1,0]]),
   surpriseY:-9*fade(phase,.52,.96),
   surpriseScale:curve(phase,[[0,1],[.4,1],[.51,.8],[.76,1],[1,1]]),
   surpriseOpacity:pulse(phase,.53,.73,.98)
  });
 }else if(object==='globe'){
  // The stand never rocks. A glass catch accompanies the pop while snow builds
  // speed inside its own shell, coasts, and settles before the real prize.
  const swirl=fade(phase,.12,.31)*(1-fade(phase,.73,.97));
  const rotation=2.1*Math.PI*fade(phase,.1,.97),clear=fade(phase,.6,.97);
  Object.assign(pose,{
   glassOpacity:mix(1,.5,clear),miniatureOpacity:mix(1,.16,clear),
   reflectionOpacity:curve(phase,[[0,1],[.28,.7],[.52,1],[.97,.45],[1,.45]]),
   reflectionX:1.7*pulse(phase,.28,.52,.8),globeGlowOpacity:.2*pulse(phase,.46,.64,.94),
   snow:Array.from({length:HOLIDAY_SNOW_COUNT},(_,i)=>{
    const angle=rotation+i*2.39996323,radius=2+(i%3);
    return {x:Math.sin(angle)*radius*swirl,y:Math.cos(angle)*radius*.7*swirl,
     opacity:swirl*(.6+(i%3)*.15)};
   })
  });
 }
 return pose;
}

/** Variables keep the cell/listeners intact and overwrite every previous skin's
 * pose. No cached SVG nodes or DOM-started animations can restart an opening. */
export function applyHolidayUnwrap(cell,pose){
 cell.style.setProperty('--parcel-opacity',String(pose.parcelOpacity));
 cell.style.setProperty('--shake',pose.shake+'deg');
 for(const [name,key,unit]of [
  ['body-y','bodyY','px'],['body-sx','bodySX',''],['body-sy','bodySY',''],
  ['upper-y','upperY','px'],['lower-y','lowerY','px'],['upper-turn','upperTurn','deg'],['lower-turn','lowerTurn','deg'],
  ['halves-opacity','halvesOpacity',''],['seam-opacity','seamOpacity',''],['glint-opacity','glintOpacity',''],
  ['interior-opacity','interiorOpacity',''],['rim-opacity','rimOpacity',''],
  ['latch-y','latchY','px'],['latch-turn','latchTurn','deg'],['latch-opacity','latchOpacity',''],
  ['cuff-y','cuffY','px'],['cuff-sx','cuffSX',''],['cuff-sy','cuffSY',''],['cuff-opacity','cuffOpacity',''],
  ['mouth-opacity','mouthOpacity',''],['toe-y','toeY','px'],['toe-turn','toeTurn','deg'],
  ['surprise-y','surpriseY','px'],['surprise-scale','surpriseScale',''],['surprise-opacity','surpriseOpacity',''],
  ['glass-opacity','glassOpacity',''],['miniature-opacity','miniatureOpacity',''],['base-opacity','baseOpacity',''],
  ['reflection-opacity','reflectionOpacity',''],['reflection-x','reflectionX','px'],['globe-glow-opacity','globeGlowOpacity','']
 ])cell.style.setProperty('--holiday-'+name,pose[key]+unit);
 pose.snow.forEach((p,i)=>{for(const [key,unit]of [['x','px'],['y','px'],['opacity','']])cell.style.setProperty('--holiday-snow-'+i+'-'+key,p[key]+unit);});
}
