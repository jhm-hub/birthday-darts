import {pinataTheme,PINATA_THEMES} from './pinata-theme.js';
import {crownPinata,pinataBat,littleCrown,candySprite,sparkleSprite,impactSprite,swingTrail,bonusArt} from './pinata-art.js';
import {projectedPinata,pinataTotal,rewardCopy,money} from './pinata-game.js';
import {PARTICLE_COUNT,BREAK_DELAY,crownPose,breakPose,particleSpec,particlePose,clamp} from './pinata-motion.js';
import {FINALE_PARTICLES,finalePose,finaleParticleSpec,finaleParticlePose} from './pinata-finale.js';
import {BONUS_PARTICLES,swingSide,bonusPose,bonusParticleSpec,bonusParticlePose,rewardLabelPose} from './pinata-bonus.js';
import {damagePose} from './pinata-damage.js';
import {HANDOFF_SPARKS,finalHitAge,handoffPose,handoffSparkPose} from './pinata-handoff.js';
import {royalExitPose,readyPose,nextReadyAt,departingPose} from './pinata-exit.js';
import {ARRIVAL_SPARKS,crownArrivalAge,crownArrivalPose,arrivalSparkPose,entranceSparkAge} from './pinata-intro.js';
import {OPENING_SPARKS,openingSparkPose} from './pinata-opening.js';
import {pinataCelebrationTier} from './pinata-celebration.js';
import {royalCoin,royalJewel,royalLeaf,grandConfetti} from './pinata-tier-art.js';
import {ROYAL_ORNAMENTS,TIER_PARTICLES,royalOrnamentPose,tierParticleSpec,tierParticlePose} from './pinata-tier-motion.js';
import {GRAND_GLINTS,grandGlintPose} from './pinata-grand.js';
import {BIRTHDAY_SPARKS,birthdaySparkPose} from './pinata-birthday.js';
import {betweenBatPose} from './pinata-between.js';
import {rewardHandoff} from './pinata-reward-handoff.js';
import {JACKPOT_PARTICLES,jackpotFrameArt,jackpotPose,jackpotLightPose,jackpotParticleSpec,jackpotParticlePose} from './pinata-jackpot.js';
let sequence=0;
export function createPinataView(root,{audio=null,preview=false,clock=Date.now,quiet=null}={}){
 const id='pinata-art-'+(++sequence);root.innerHTML=`<section class="pinata-stage" aria-label="Piñata Party"><div class="pina-hanging">${crownPinata(id)}</div><div class="pina-arrival-sparks" aria-hidden="true">${Array.from({length:ARRIVAL_SPARKS},()=>`<i>${sparkleSprite()}</i>`).join('')}</div><div class="pina-opening-sparks" aria-hidden="true">${Array.from({length:OPENING_SPARKS},()=>`<i>${sparkleSprite()}</i>`).join('')}</div><div class="pina-swing-side" aria-hidden="true"><div class="pina-swish">${swingTrail()}</div><div class="pina-impact" aria-hidden="true">${impactSprite()}</div></div><div class="pina-bat" aria-hidden="true">${pinataBat()}</div><div class="pina-particles" aria-hidden="true">${Array.from({length:PARTICLE_COUNT},(_,i)=>{const p=particleSpec(i);return `<i class="${p.candy?'candy':p.star?'star':'paper'}" style="--c:${['#ffd48e','#ffb3da','#b4eadd','#d9bdff','#a5e4ff'][i%5]};width:${p.width}px;height:${p.height}px">${p.candy?candySprite(i):p.star?sparkleSprite():''}</i>`;}).join('')}</div><div class="pina-jackpot-frame" aria-hidden="true">${jackpotFrameArt()}</div><div class="pina-jackpot-particles" aria-hidden="true">${Array.from({length:JACKPOT_PARTICLES},(_,i)=>`<i>${i%4===3?sparkleSprite():royalCoin()}</i>`).join('')}</div><div class="pina-bonus-feature" aria-hidden="true">${bonusArt()}</div><div class="pina-bonus-token" aria-hidden="true"><span></span></div><div class="pina-bonus-particles" aria-hidden="true">${Array.from({length:BONUS_PARTICLES},(_,i)=>`<i>${i<6?`<span class="pina-reward-coin">${royalCoin()}</span>`:''}<span class="pina-reward-fragment">${i>=12||i%3===0?sparkleSprite():candySprite(i%2?1:3)}</span></i>`).join('')}</div><div class="pina-reward" aria-live="polite"><span class="pina-reward-kicker"></span><strong></strong><small></small></div><footer class="pina-footer"><div><small>SWINGS<br>LEFT</small><strong class="pina-count"></strong></div><div><small>COLLECTED</small><strong class="pina-cash"></strong></div><div><small>MULTIPLIER</small><strong class="pina-mult"></strong></div><div><small>TOTAL SO FAR</small><strong class="pina-bank"></strong></div></footer><div class="pina-handoff-sparks" aria-hidden="true">${Array.from({length:HANDOFF_SPARKS},()=>`<i>${sparkleSprite()}</i>`).join('')}</div><div class="pina-finale-particles" aria-hidden="true">${Array.from({length:FINALE_PARTICLES},(_,i)=>{const p=finaleParticleSpec(i);return `<i class="${p.candy?'candy':p.star?'star':'paper'}" style="--c:${['#efc47e','#f5a6cb','#b4e8d5','#c8a2ed'][i%4]};width:${p.size}px;height:${p.size}px">${p.candy?candySprite(i+Math.floor(i/2)):p.star?sparkleSprite():''}</i>`;}).join('')}</div><div class="pina-tier-ornaments" aria-hidden="true">${Array.from({length:ROYAL_ORNAMENTS},(_,i)=>`<i><span class="tier-coin">${royalLeaf()}</span><span class="tier-jewel">${royalJewel(i)}</span></i>`).join('')}</div><div class="pina-tier-particles" aria-hidden="true">${Array.from({length:TIER_PARTICLES},(_,i)=>`<i class="${i%4===0?'treasure':'paper'}" style="--c:${['#f6c978','#d8b3ef','#ffaed2','#aee5d1'][i%4]}">${i%4===0?`<span class="tier-coin">${royalCoin()}</span>`:''}<span class="tier-jewel">${grandConfetti(i)}</span></i>`).join('')}</div><div class="pina-grand-glints" aria-hidden="true">${Array.from({length:GRAND_GLINTS},()=>`<i>${sparkleSprite()}</i>`).join('')}</div><div class="pina-birthday-sparks" aria-hidden="true">${Array.from({length:BIRTHDAY_SPARKS},()=>`<i>${sparkleSprite()}</i>`).join('')}</div><div class="pina-finale"><div class="pina-final-crest">${littleCrown()}</div><small class="pina-final-title"></small><div class="pina-total-wrap"><div class="pina-total-tag"><small>FINAL TOTAL</small><strong class="pina-final-amount"></strong></div></div><p></p></div></section>`;
 const $=s=>root.querySelector(s),stage=$('.pinata-stage'),hang=$('.pina-hanging'),halves=[...root.querySelectorAll('.pina-half')],particles=[...root.querySelectorAll('.pina-particles i')],finalParticles=[...root.querySelectorAll('.pina-finale-particles i')],birthdaySparks=[...root.querySelectorAll('.pina-birthday-sparks i')],grandGlints=[...root.querySelectorAll('.pina-grand-glints i')],tierParticles=[...root.querySelectorAll('.pina-tier-particles i')],tierOrnaments=[...root.querySelectorAll('.pina-tier-ornaments i')],handoffSparks=[...root.querySelectorAll('.pina-handoff-sparks i')],arrivalSparks=[...root.querySelectorAll('.pina-arrival-sparks i')],openingSparks=[...root.querySelectorAll('.pina-opening-sparks i')],footerParts=[...root.querySelectorAll('.pina-footer>div')],bonusParticles=[...root.querySelectorAll('.pina-bonus-particles i')],jackpotParticles=[...root.querySelectorAll('.pina-jackpot-particles i')],jackpotLights=[...root.querySelectorAll('.pina-jackpot-light')],tears=[...root.querySelectorAll('.pina-damage-hit')].map(el=>({el,main:[...el.querySelectorAll('.pina-tear-main path')],branches:[...el.querySelectorAll('.pina-tear-branches path')],curl:el.querySelector('.pina-paper-curl')})),reduced=matchMedia('(prefers-reduced-motion:reduce)');let snapshot=null,offset=0,visible=true,frame,lastText='',idleSince=null,activeTheme=null;
 const fit=()=>{const s=Math.min(root.clientWidth/420,root.clientHeight/460);stage.style.transform=`translate(-50%,-50%) scale(${s})`;};const resize=new ResizeObserver(fit);resize.observe(root);fit();
 function applyTheme(theme){
  if(activeTheme===theme)return;
  activeTheme=theme;lastText='';stage.dataset.theme=theme;
  const look=PINATA_THEMES[theme];
  for(const image of root.querySelectorAll('[data-pinata-asset]'))image.setAttribute('href',look[image.dataset.pinataAsset]);
  const colors=theme==='christmas'?['#db354d','#78d8ad','#fff2d6','#ecc36e']:['#ffd48e','#ffb3da','#b4eadd','#d9bdff','#a5e4ff'];
  particles.forEach((el,i)=>el.style.setProperty('--c',colors[i%colors.length]));
  const finalColors=theme==='christmas'?colors:['#efc47e','#f5a6cb','#b4e8d5','#c8a2ed'];
  finalParticles.forEach((el,i)=>el.style.setProperty('--c',finalColors[i%finalColors.length]));
 }
 function render(){
  const theme=pinataTheme(snapshot?.round?snapshot.round.preset?.theme:snapshot?.widget?.theme);applyTheme(theme);
  const look=PINATA_THEMES[theme];
  const now=clock()+offset,r=snapshot?.round,show=visible&&(preview||!!r),still=quiet===null?reduced.matches:quiet(),exit=royalExitPose(r,now,still),time=exit.sceneTime;
  const entry=readyPose(preview?(idleSince===null?null:now-idleSince):(r?now-r.startedAt:null),still),opacity=exit.stageOpacity*entry.opacity;
  stage.style.opacity=show?opacity:0;stage.setAttribute('aria-hidden',String(!show||opacity<=0));
  audio?.update(show&&!exit.silent?r:null,now);
  if(show){
   const shot=r?.flight??r?.hits.at(-1),shown=projectedPinata(r,time),elapsed=shot?time-shot.startAt:-1,after=shot?time-shot.hitAt:-1,finalAge=finalHitAge(r,time),final=finalAge!==null,burst=final&&after>=BREAK_DELAY,tier=pinataCelebrationTier(pinataTotal(shown),r?.preset.celebration),finish=finalePose(finalAge??-1,still,tier),handoff=handoffPose(finalAge,still,tier),celebrate=final&&finish.visible,liveAfter=shot?now-shot.hitAt:-1,liveFinalAge=finalHitAge(r,now);
   stage.dataset.tier=String(tier);
   const arrivalAge=crownArrivalAge(r,time),arrival=crownArrivalPose(arrivalAge,still),sparkAge=entranceSparkAge(r,time,preview?idleSince:null);
   const rewardFlow=rewardHandoff(r,time,still),rewardShot=rewardFlow.shot,rewardAfter=rewardFlow.after,liveRewardAfter=rewardShot?now-rewardShot.hitAt:-1;
   const side=swingSide(shot?.index),kind=rewardShot?.prize.kind,motion=crownPose(after,still),bonus=bonusPose(kind,rewardAfter,still),sway=still?0:Math.sin(time/940)*1.25;
   hang.style.transform=`translate(${Math.round(motion.x*side)}px,${Math.round(motion.y+entry.crownY+arrival.y)}px) rotate(${sway+arrival.angle+motion.angle*side*(burst?1-clamp((after-BREAK_DELAY)/400):1)}deg)`;
   hang.style.opacity=exit.artOpacity;
   $('.pina-paper').style.transform=`scale(${1+motion.squash},${1-motion.squash})`;
   $('.pina-tassels').style.transform=`rotate(${motion.tassel*.35*side+arrival.tassel}deg)`;
   const fracture=burst?breakPose(after,still):{x:0,y:0,angle:0,opacity:1,seam:0};
   halves.forEach((el,i)=>{const d=i?1:-1;el.style.transform=`translate(${d*fracture.x}px,${fracture.y}px) rotate(${d*fracture.angle}deg)`;el.style.opacity=fracture.opacity;});
   $('.pina-seam').style.opacity=fracture.seam;
   tears.forEach((tear,i)=>{const v=damagePose(r,time,i,still),state=JSON.stringify(v);if(tear.state===state)return;tear.state=state;tear.el.style.opacity=v.opacity;for(const [paths,p] of [[tear.main,v.main],[tear.branches,v.branches]])for(const path of paths){path.style.strokeDasharray='1';path.style.strokeDashoffset=1-p;}tear.curl.style.opacity=v.curl;tear.curl.style.transform=`rotate(${v.angle}deg)`;});
   $('.pina-gleam').style.opacity=burst?0:Math.max(motion.glint,crownArrivalPose(sparkAge,still).glint);
   arrivalSparks.forEach((el,i)=>{const v=arrivalSparkPose(i,sparkAge,still);el.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){el.style.width=v.size+'px';el.style.height=v.size+'px';el.style.transform=`translate(${v.x-v.size/2}px,${v.y-v.size/2}px)`;}});
   $('.pina-rope').style.opacity=handoff.ropeOpacity;
   $('.pina-swing-side').style.transform=`scaleX(${side})`;$('.pina-swing-side').style.opacity=exit.artOpacity;
   const pose=betweenBatPose(elapsed,shot?.index,{final,quiet:still}),bat=$('.pina-bat');
   openingSparks.forEach((el,i)=>{const v=openingSparkPose(i,elapsed,shot?.index,still);el.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){el.style.width=v.size+'px';el.style.height=v.size+'px';el.style.transform=`translate(${v.x-v.size/2}px,${v.y-v.size/2}px)`;}});
   bat.style.opacity=pose.opacity*exit.artOpacity;bat.style.zIndex=pose.behind?1:4;bat.style.transform=`translate(${pose.x-30}px,${pose.y-222}px) rotate(${pose.angle}deg)`;
   $('.pina-swish').style.opacity=pose.trail*.6;
   const impact=$('.pina-impact'),flash=after>=0&&after<200&&!still;impact.style.opacity=flash?1-clamp((after-40)/160):0;impact.style.transform=`scale(${.72+clamp(after/200)*.5}) rotate(-9deg)`;
   particles.forEach((p,i)=>{const v=departingPose(t=>particlePose(i,t,{breaking:final,quiet:still,side}),after,liveAfter);p.style.opacity=v.opacity*handoff.burstOpacity*exit.artOpacity;if(v.opacity>0)p.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.angle}deg) scaleX(${v.flip})`;});
   finalParticles.forEach((p,i)=>{const v=departingPose(t=>finaleParticlePose(i,t,still,tier),finalAge??-1,liveFinalAge??-1);p.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){const size=finaleParticleSpec(i,tier).size;p.style.width=size+'px';p.style.height=size+'px';p.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.angle}deg) scaleX(${v.flip})`;}});
   tierOrnaments.forEach((p,i)=>{const v=departingPose(t=>royalOrnamentPose(i,t,tier,still),finalAge??-1,liveFinalAge??-1);p.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){p.style.width=v.size+'px';p.style.height=v.size+'px';p.style.transform=`translate(${v.x-v.size/2}px,${v.y-v.size/2}px) rotate(${v.angle}deg) scaleX(${v.flip??1})`;}});
   birthdaySparks.forEach((p,i)=>{const v=departingPose(t=>birthdaySparkPose(i,t,tier,still),finalAge??-1,liveFinalAge??-1);p.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){p.style.width=v.size+'px';p.style.height=v.size+'px';p.style.transform=`translate(${v.x-v.size/2}px,${v.y-v.size/2}px) scale(${v.scale})`;}});
   grandGlints.forEach((p,i)=>{const v=departingPose(t=>grandGlintPose(i,t,tier,still),finalAge??-1,liveFinalAge??-1);p.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){p.style.width=v.size+'px';p.style.height=v.size+'px';p.style.transform=`translate(${v.x-v.size/2}px,${v.y-v.size/2}px)`;}});
   tierParticles.forEach((p,i)=>{const v=departingPose(t=>tierParticlePose(i,t,tier,still),finalAge??-1,liveFinalAge??-1),spec=tierParticleSpec(i,tier);p.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0){p.style.setProperty('--c',(theme==='christmas'?['#f2c76e','#fff2d6','#dc3e54','#8addb7']:tier===1?['#f8cd78','#ffe6a5','#ffc3d7','#e7b47a']:['#f6c978','#d8b3ef','#ffaed2','#aee5d1'])[(tier?Math.floor(i/2):i)%4]);p.style.width=spec.size+'px';p.style.height=spec.size+'px';p.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.angle}deg) scaleX(${v.flip??1})`;}});
   handoffSparks.forEach((p,i)=>{const v=departingPose(t=>handoffSparkPose(i,t,still),finalAge,liveFinalAge);p.style.opacity=v.opacity*exit.artOpacity;if(v.opacity>0)p.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.angle}deg) scale(${v.scale})`;});
   const jackpot=jackpotPose(kind,rewardAfter,still),frame=$('.pina-jackpot-frame');frame.dataset.kind=kind??'';frame.style.opacity=jackpot.opacity*rewardFlow.opacity*exit.artOpacity;frame.style.transform=`translateY(${jackpot.y}px) scale(${jackpot.scale})`;
   jackpotLights.forEach((el,i)=>{el.style.opacity=jackpotLightPose(i,kind,rewardAfter,still);});
   $('.pina-jackpot-particles').dataset.kind=kind??'';
   jackpotParticles.forEach((el,i)=>{const v=departingPose(t=>jackpotParticlePose(i,kind,t,still),rewardAfter,liveRewardAfter);el.style.opacity=v.opacity*rewardFlow.opacity*exit.artOpacity;if(v.opacity>0){const size=jackpotParticleSpec(i,kind).size;el.style.width=size+'px';el.style.height=size+'px';el.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.angle}deg) scaleX(${v.flip})`;}});
   const feature=$('.pina-bonus-feature');feature.dataset.kind=kind??'';feature.style.opacity=bonus.opacity*rewardFlow.opacity*exit.artOpacity;feature.style.transform=`translateY(${bonus.y}px) scale(${bonus.scale})`;$('.pina-bonus-orbit').style.transform=`rotate(${bonus.orbit}deg)`;feature.style.setProperty('--bonus-light',bonus.light);$('.pina-bonus-halo').style.opacity=bonus.haloOpacity;$('.pina-bonus-halo').style.transform=`scale(${bonus.haloScale})`;$('.pina-bonus-encore>span').style.transform=`rotate(${bonus.batAngle}deg)`;
   const token=$('.pina-bonus-token');token.style.opacity=bonus.tokenOpacity*rewardFlow.opacity*exit.artOpacity;token.style.transform=`translate(${bonus.tokenX}px,${bonus.tokenY}px) rotate(${bonus.tokenAngle}deg) scale(${bonus.tokenScale})`;
   $('.pina-mult').style.transform=`scale(${bonus.bankScale})`;$('.pina-bank').style.transform=`translateY(${handoff.bankY}px) scale(${bonus.bankScale})`;$('.pina-count').style.transform=`scale(${bonus.countScale})`;
   $('.pina-bonus-particles').dataset.kind=kind??'';
   bonusParticles.forEach((p,i)=>{const v=departingPose(t=>bonusParticlePose(i,kind,t,still),rewardAfter,liveRewardAfter);p.style.opacity=v.opacity*rewardFlow.opacity*exit.artOpacity;if(v.opacity>0){const size=bonusParticleSpec(i,kind).size;p.style.width=size+'px';p.style.height=size+'px';p.style.transform=`translate(${v.x}px,${v.y}px) rotate(${v.angle}deg)`;}});
   const revealDelay=kind==='cash'?120:160,reward=$('.pina-reward'),reveal=rewardShot&&rewardAfter>=revealDelay&&(finalAge===null||handoff.rewardOpacity>0);reward.style.opacity=reveal?rewardFlow.opacity*handoff.rewardOpacity*exit.detailOpacity:0;reward.setAttribute('aria-hidden',String(!reveal));const label=rewardLabelPose(kind,rewardAfter,still);reward.style.transform=`translateY(${label.y+rewardFlow.y+handoff.rewardY}px) scale(${label.scale})`;reward.style.setProperty('--reward-light',label.light);
   footerParts.slice(0,-1).forEach(el=>{el.style.opacity=handoff.detailOpacity*exit.detailOpacity;el.setAttribute('aria-hidden',String(handoff.detailOpacity===0));});
   footerParts.at(-1).querySelector('small').style.opacity=handoff.captionOpacity*exit.detailOpacity;$('.pina-bank').style.opacity=handoff.bankOpacity*exit.amountOpacity;$('.pina-footer').setAttribute('aria-hidden',String(handoff.bankOpacity===0));
   const finale=$('.pina-finale');finale.setAttribute('aria-hidden',String(!celebrate));finale.style.opacity=celebrate?1:0;
   const crest=$('.pina-final-crest');crest.style.opacity=finish.crestOpacity*exit.artOpacity;crest.style.transform=`translateY(${finish.crestY+exit.crestY}px) rotate(${finish.crestAngle}deg) scale(${finish.crestScale})`;
   $('.pina-final-title').style.opacity=finish.titleOpacity*exit.titleOpacity;
   $('.pina-total-wrap').style.opacity=finish.amountOpacity*exit.amountOpacity;$('.pina-total-wrap').style.transform=`translateY(${exit.amountY+(finish.amountY??0)}px) scale(${finish.amountScale})`;$('.pina-total-wrap').setAttribute('aria-hidden',String(finish.amountOpacity*exit.amountOpacity===0));
   finale.querySelector('p').style.opacity=finish.detailOpacity*exit.detailOpacity;
   const key=JSON.stringify([snapshot?.widget?.swings,r?.id,shown?.cashCents,shown?.multiplier,shown?.remaining,shot?.id,rewardShot?.id,celebrate,!!reveal,tier]);
   if(key!==lastText){lastText=key;$('.pina-count').textContent=String(shown?.remaining??snapshot?.widget?.swings??5);$('.pina-cash').textContent=money(shown?.cashCents??0);$('.pina-mult').textContent='×'+(shown?.multiplier??1);$('.pina-bank').textContent=money(pinataTotal(shown));
    $('.pina-bonus-token span').textContent=kind==='extra'?'+'+(rewardShot.prize.granted??rewardShot.prize.value):'';
    $('.pina-reward-kicker').textContent=look.rewardLabels[kind]??'';
    if(reveal){const copy=rewardCopy(rewardShot.prize);reward.dataset.kind=rewardShot.prize.kind;reward.querySelector('strong').textContent=rewardShot.prize.kind==='cash'?money(Math.round(rewardShot.prize.value*100)):copy.main;reward.querySelector('small').textContent=copy.detail;}else{reward.querySelector('strong').textContent='';reward.querySelector('small').textContent='';}
    $('.pina-final-title').textContent=look.winTitles[tier];
    finale.querySelector('strong').textContent=money(pinataTotal(shown));finale.querySelector('p').textContent=money(shown?.cashCents??0)+' collected × '+(shown?.multiplier??1);
    for(const [sel,max,width] of [['.pina-count',25,53],['.pina-bank',28,70],['.pina-cash',25,66],['.pina-mult',25,59],['.pina-final-amount',84,314],['.pina-reward>strong',48,360],['.pina-finale p',16,350]]){const el=$(sel);el.style.fontSize=Math.min(max,width/(Math.max(1,el.textContent.length)*.62))+'px';}
   }
  }
  frame=requestAnimationFrame(render);
 }
 frame=requestAnimationFrame(render);
 return {update(s,{show=true,readyAt}={}){idleSince=readyAt===undefined?nextReadyAt(snapshot,s,s.serverNow,idleSince):(Number.isFinite(readyAt)?readyAt:null);snapshot=s;offset=s.serverNow-clock();visible=show;},dispose(){cancelAnimationFrame(frame);resize.disconnect();root.replaceChildren();}};
}
