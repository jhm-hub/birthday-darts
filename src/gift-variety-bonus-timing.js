// Milliseconds from the visible prize reveal. Motion and sound share these
// contacts so a late render can join the current moment without replaying it.
export const VARIETY_BONUS_BEATS=Object.freeze({
 double:Object.freeze({charge:0,latch:280,end:760}),
 chain:Object.freeze({start:140,impact:140,burstEcho:330,first:360,second:680,end:1150}),
 multiply:Object.freeze({impact:140,burstEcho:330,end:1000}),
 coal:Object.freeze({impact:110,bounce:285,end:720}),
 boostedCash:Object.freeze({first:0,second:160,end:640})
});
export function varietyBonusKind(shot){
 const p=shot?.prize;
 if(!p)return null;
 if(['double','chain','coal','multiply'].includes(p.kind))return p.kind;
 if(p.kind==='cash'&&Number(p.baseCents)>0&&Number(p.awardedCents)===Number(p.baseCents)*2)return 'boostedCash';
 return null;
}
