import {huntBonusCue} from './gift-hunt-bonus-cues.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const lerp=(a,b,t)=>a+(b-a)*t;
const fade=(age,at,duration)=>age<at?0:1-ease((age-at)/duration);
const crest=(age,at,rise,fall)=>age<at?ease((age-at+rise)/rise):fade(age,at,fall);
const length=(a,b)=>Math.abs(b.x-a.x)+Math.abs(b.y-a.y);
function atDistance(points,at){
 for(let i=1;i<points.length;i++){
  const n=length(points[i-1],points[i]);if(at<=n)return {x:lerp(points[i-1].x,points[i].x,clamp(at/(n||1))),y:lerp(points[i-1].y,points[i].y,clamp(at/(n||1)))};at-=n;
 }
 return points.at(-1);
}
function slicePath(points,start,end){
 const result=[atDistance(points,start)];let walked=0;
 for(let i=1;i<points.length;i++){walked+=length(points[i-1],points[i]);if(walked>start&&walked<end)result.push(points[i]);}
 result.push(atDistance(points,end));return result.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ');
}
function pixelCorners(x,y,w,h,cut=4){
 return [-1,1].flatMap(dx=>[-1,1].map(dy=>`M${x+dx*(w-cut*2)} ${y+dy*h}h${dx*cut}v${-dy*cut}h${dx*cut}v${-dy*cut}`)).join(' ');
}

/** Local accents use the saved absolute reveal clock, with no looping effects. */
export function huntBonusMotion(shot,time,{rows=5,cols=5,cellPoint,reduced=false}={}){
 const age=time-Number(shot?.revealAt),revealed=!!shot&&Number.isFinite(time)&&Number.isFinite(shot.revealAt)&&age>=0;
 const cue=huntBonusCue(revealed?shot:null);
 const empty={cue,active:false,revealed:false,age,links:[],particles:[],ring:{path:'',opacity:0},glow:0,scale:1,barGlow:0};
 if(!shot||!Number.isFinite(time)||!Number.isFinite(shot.revealAt)||age<0)return empty;
 const result={...empty,revealed:true};
 if(reduced||age>=cue.endAt||!['chain','multiply','double','boostedCash'].includes(cue.kind)||typeof cellPoint!=='function')return result;
 const source=cellPoint(shot.cell);if(!source)return result;
 result.active=true;
 const burst=crest(age,cue.impactAt,140,360),hit=cue.collectAt==null?0:crest(age,cue.collectAt,100,270);
 result.glow=Math.max(burst,hit*.8);result.scale=1+(.05+cue.tier*.015)*burst;
 result.barGlow=Math.max(crest(age,cue.impactAt,140,260)*.45,hit);
 if(cue.kind==='multiply'&&cue.tier>1)result.barGlow=Math.max(result.barGlow,.6*crest(age,420,110,240));
 if(cue.kind==='chain'){
  result.links=cue.targets.flatMap((cell,index)=>{
   const to=cellPoint(cell);if(!to)return [];
   const arrival=cue.contacts[index],start=arrival-220,t=clamp((age-start)/220);
   const middle=(source.x+to.x)/2,route=[source,{x:middle,y:source.y},{x:middle,y:to.y},to];
   const total=route.slice(1).reduce((sum,p,i)=>sum+length(route[i],p),0),travel=age>=start&&age<arrival;
   return [{cell,index,head:atDistance(route,total*t),path:travel?slicePath(route,Math.max(0,total*t-42),total*t):'',
    opacity:travel?Math.min(1,(age-start)/30):0,arrival:fade(age,arrival,300),reached:age>=arrival}];
  });
  result.barGlow=Math.max(result.barGlow,...cue.contacts.map(at=>fade(age,at,180)*.65));
 }
 // Four disconnected pixel rays live inside the selected cell; fragments stay in its
 // corners. There is no board shake, full-screen wash, or particle over text.
 const width=396/cols,height=326/rows,ringTime=clamp((age-35)/410);
 const ringStrength=age<35?0:Math.sin(Math.PI*ringTime)*(cue.tier===1?.55:.8);
 result.ring={path:pixelCorners(source.x,source.y,Math.min(width*.46,28)+2*ringTime,Math.min(height*.43,23)+2*ringTime,4),opacity:ringStrength};
 const colors=cue.kind==='chain'?['#afffe0','#fff0aa','#ffc2de']:['#f3ceff','#ffe9a7','#ffb6db'];
 const waves=cue.tier>=2?2:1;
 for(let wave=0;wave<waves;wave++){
  const at=wave?(cue.collectAt??580):140,duration=wave?390:480,t=(age-at)/duration;if(t<0||t>=1)continue;
  for(let i=0;i<(cue.tier===3?8:4);i++){
   const side=i%4,dx=side%2?1:-1,dy=side<2?-1:1;
   const travel=ease(t),extra=i>=4;
   result.particles.push({x:source.x+dx*lerp(width*(extra?.26:.35),width*.47,travel),y:source.y+dy*lerp(height*(extra?.35:.28),height*.44,travel),
    size:extra?2:cue.tier===3?4:3,opacity:(1-t)*Math.min(1,t*9),color:colors[(i+wave)%colors.length]});
  }
 }
 return result;
}
