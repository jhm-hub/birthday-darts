// Milliseconds from the visible prize reveal. Motion and sound share these
// contacts so a late render can join the current moment without replaying it.
export const VARIETY_BONUS_BEATS=Object.freeze({
 double:Object.freeze({charge:0,latch:280,end:760}),
 chain:Object.freeze({start:0,first:180,second:420,end:920}),
 coal:Object.freeze({impact:110,bounce:285,end:720}),
 boostedCash:Object.freeze({first:0,second:160,end:640})
});
export function varietyBonusKind(shot){
 const p=shot?.prize;
 if(!p)return null;
 if(['double','chain','coal'].includes(p.kind))return p.kind;
 if(p.kind==='cash'&&Number(p.baseCents)>0&&Number(p.awardedCents)===Number(p.baseCents)*2)return 'boostedCash';
 return null;
}
