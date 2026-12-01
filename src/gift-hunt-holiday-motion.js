import {holidayTheme} from './gift-hunt-holiday-art.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;
export const HOLIDAY_SNOW_COUNT=10;

function idle(object){return {
 object,age:0,progress:0,revealed:false,parcelOpacity:1,shake:0,
 bodyY:0,bodySX:1,bodySY:1,upperY:0,lowerY:0,upperTurn:0,lowerTurn:0,
 halvesOpacity:1,seamOpacity:1,glintOpacity:0,cuffY:0,cuffSX:1,cuffSY:1,cuffOpacity:1,
 surpriseY:0,surpriseScale:1,surpriseOpacity:0,glassOpacity:1,miniatureOpacity:1,baseOpacity:1,
 snow:Array.from({length:HOLIDAY_SNOW_COUNT},()=>({x:0,y:0,opacity:0}))
};}
function settled(object){
 const pose={...idle(object),progress:1,revealed:true,parcelOpacity:.3};
 if(object==='ornament')Object.assign(pose,{upperY:-6,lowerY:6,upperTurn:-6,lowerTurn:6,halvesOpacity:.65,seamOpacity:0});
 if(object==='stocking')Object.assign(pose,{bodySY:.97,cuffY:-5,cuffOpacity:.5});
 if(object==='globe')Object.assign(pose,{glassOpacity:.3,miniatureOpacity:.22,baseOpacity:.75});
 return pose;
}

/** Pure object choreography on the existing committed shot clock. No reward or
 * board data is inspected. A reload or theme switch resumes this same pose.
 * Gift themes are intentionally delegated to the existing bow/lid choreography.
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
 // A short selection breath, then a bounded anticipation and one opening beat.
 // All three props clear before the existing prize text appears; no new timer.
 const anticipation=smooth((progress-(opening ? .19 : .08))/.3)*(1-smooth((progress-.47)/.2));
 const open=smooth((progress-.55)/.4),release=smooth((time-revealAt)/180);
 const pose={...rest,age:Math.min(age,finishAt-startAt),progress,revealed,parcelOpacity:mix(1,.3,release)};
 if(object==='ornament'){
  const turn=Math.sin(progress*Math.PI*4)*3.8*anticipation;
  Object.assign(pose,{shake:turn,bodyY:-1.4*anticipation,upperY:-6*open,lowerY:6*open,
   upperTurn:-6*open,lowerTurn:6*open,halvesOpacity:mix(1,.65,open),seamOpacity:1-open,
   glintOpacity:Math.sin(Math.PI*clamp((progress-.5)/.5))*.65});
 }else if(object==='stocking'){
  const squash=anticipation*(1-open),bounce=Math.sin(Math.PI*clamp((progress-.45)/.5));
  Object.assign(pose,{bodyY:-3*bounce,bodySX:1+.035*squash,bodySY:1-.06*squash-.03*open,
   cuffY:-5*open,cuffSX:1+.09*squash,cuffSY:1-.07*squash,cuffOpacity:mix(1,.5,open),
   surpriseY:-10*open,surpriseScale:.8+.2*open,
   surpriseOpacity:smooth((progress-.62)/.14)*(1-smooth((progress-.88)/.12))});
 }else if(object==='globe'){
  const swirl=smooth((progress-.12)/.23)*(1-smooth((progress-.73)/.23));
  Object.assign(pose,{shake:Math.sin(progress*Math.PI*3)*1.5*anticipation,
   glassOpacity:mix(1,.3,open),miniatureOpacity:mix(1,.22,open),baseOpacity:mix(1,.75,open),
   snow:Array.from({length:HOLIDAY_SNOW_COUNT},(_,i)=>{
    const angle=progress*Math.PI*3+i*2.39996323,radius=2+(i%3);
    return {x:Math.sin(angle)*radius*swirl,y:Math.cos(angle)*radius*.7*swirl,opacity:swirl*(.6+(i%3)*.15)};
   })});
 }
 return pose;
}

/** CSS variables keep the persistent cell and listeners intact. No cached SVG
 * nodes are used, so replacing only its art on a theme switch is safe. */
export function applyHolidayUnwrap(cell,pose){
 cell.style.setProperty('--parcel-opacity',String(pose.parcelOpacity));
 cell.style.setProperty('--shake',pose.shake+'deg');
 for(const [name,key,unit]of [
  ['body-y','bodyY','px'],['body-sx','bodySX',''],['body-sy','bodySY',''],
  ['upper-y','upperY','px'],['lower-y','lowerY','px'],['upper-turn','upperTurn','deg'],['lower-turn','lowerTurn','deg'],
  ['halves-opacity','halvesOpacity',''],['seam-opacity','seamOpacity',''],['glint-opacity','glintOpacity',''],
  ['cuff-y','cuffY','px'],['cuff-sx','cuffSX',''],['cuff-sy','cuffSY',''],['cuff-opacity','cuffOpacity',''],
  ['surprise-y','surpriseY','px'],['surprise-scale','surpriseScale',''],['surprise-opacity','surpriseOpacity',''],
  ['glass-opacity','glassOpacity',''],['miniature-opacity','miniatureOpacity',''],['base-opacity','baseOpacity','']
 ])cell.style.setProperty('--holiday-'+name,pose[key]+unit);
 pose.snow.forEach((p,i)=>{for(const [key,unit]of [['x','px'],['y','px'],['opacity','']])cell.style.setProperty('--holiday-snow-'+i+'-'+key,p[key]+unit);});
}
