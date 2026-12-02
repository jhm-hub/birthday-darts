import {activeGiftSVG} from './gift-concept-art.js';
import {giftSVG} from './gift-art.js';
import {candyBowFrames} from './gift-candy-bow.js';
import {candyPaperFinish,candyTiedBow} from './gift-candy-finish.js';

// Decorative themes are independent of the sealed prizes and color placement.
export const HUNT_THEMES=Object.freeze([
 {id:'candy',name:'Candy Confetti',letter:'',description:'The original candy-colored presents and cream bows.',object:'gift',action:'Unwrap'},
 {id:'peppermint',name:'Pink Peppermint',letter:'A',description:'Bright pink, mint and cream wrapping with candy stripes and holly.',object:'gift',action:'Unwrap'},
 {id:'royale',name:'Christmas Royale',letter:'B',description:'Ruby, emerald and ivory gifts with rich gold ribbon and festive stars.',object:'gift',action:'Unwrap'},
 {id:'snowqueen',name:'Snow Queen',letter:'C',description:'Icy blue, blush and pearl gifts with snowflakes and silver bows.',object:'gift',action:'Unwrap'},
 {id:'ornaments',name:'Ornament Wishes',letter:'D',description:'Polished pink, emerald and cream baubles with gilded details.',object:'ornament',action:'Open ornament'},
 {id:'stockings',name:'Stocking Surprises',letter:'E',description:'Plush festive stockings with fluffy cuffs and stitched holiday details.',object:'stocking',action:'Open stocking'},
 {id:'globes',name:'Snow Globe Secrets',letter:'F',description:'Snowy miniature worlds in blue, blush and pearl glass.',object:'globe',action:'Reveal globe'},
].map(Object.freeze));
export function normalizeHuntTheme(value){return typeof value==='string'&&HUNT_THEMES.some(theme=>theme.id===value)?value:'candy';}
export function holidayTheme(value){return HUNT_THEMES.find(theme=>theme.id===normalizeHuntTheme(value));}
const variant=value=>Number.isFinite(value)?((Math.trunc(value)%5)+5)%5:0;
const path=(d,fill,extra='')=>`<path d="${d}" fill="${fill}"${extra}/>`;
const group=(name,art,extra='')=>`<g class="${name}"${extra}>${art}</g>`;
const shell=(object,art)=>`<svg data-holiday-object="${object}" viewBox="0 0 56 64" aria-hidden="true" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${art}</svg>`;
const fuller=(art,vertical=1)=>`<g transform="translate(28 36) scale(1.1 ${vertical}) translate(-28 -36)">${art}</g>`;
const shadow=()=>path('M10 59H46V61H49V63H9V62H6V60H10Z','#160c23',' opacity=".2"');
const gold=['#fff5ca','#ffe49a','#e8b95c','#b67d39','#77502f'];
const ribbon={
 gold:['#efd078','#fff6cc','#c3944d','#986333','#69432e','#b98443'],
 pink:['#ef7faf','#ffe2ef','#c94e86','#963354','#642b40','#b4577e'],
 ruby:['#db496b','#ffbac1','#a52c51','#77233f','#4e2336','#b44661'],
 green:['#5ab18b','#c1f1c7','#357960','#245441','#1d3b34','#468966'],
 silver:['#e2e7f3','#ffffff','#a6aecb','#777e9f','#4d516e','#a2a6bf']
};
function recolorRibbon(art,colors){
 const old=['#fff0b2','#fffbe2','#cda874','#9f745c','#775344','#b58a63'];
 const map=Object.fromEntries(old.map((value,i)=>[value,colors[i]]));
 return art.replace(/#[0-9a-f]{6}/gi,color=>map[color.toLowerCase()]??color);
}
function cross(x,y,color,size=1){return path(`M${x} ${y-2*size}h${size}v${2*size}h${2*size}v${size}h-${2*size}v${2*size}h-${size}v-${2*size}h-${2*size}v-${size}h${2*size}Z`,color);}
function snowflake(x,y,color='#fff3e3'){
 return path(`M${x} ${y-5}h1v3h2v-2h1v1h1v1h-2v2h3v1h-3v2h2v1h-1v1h-1v-2h-2v3h-1v-3h-2v2h-1v-1h-1v-1h2v-2h-3v-1h3v-2h-2v-1h1v-1h1v2h2Z`,color);
}
function star(x,y,light=gold[0],base=gold[2],shade=gold[3]){
 return path(`M${x-1} ${y-6}h2v3h2v2h3v2h-3v2h-2v3h-2v-3h-2v-2h-3v-2h3v-2h2Z`,shade)+
 path(`M${x} ${y-4}h1v3h3v1h-3v3h-1v-3h-3v-1h3Z`,base)+path(`M${x} ${y-4}h1v3h-1ZM${x-3} ${y-1}h3v1h-3Z`,light);
}
function holly(x,y){
 return path(`M${x} ${y}h-2v-2h-3v-2h-3v4h2v3h4v2h3v-3h2v-2h3v-4h-4v2h-2Z`,'#214c3a')+
 path(`M${x-6} ${y-3}h2v2h3v2h-2v-1h-2ZM${x+1} ${y}h2v-2h2v-1h2v2h-3v2h-3Z`,'#6eac76')+
 path(`M${x-2} ${y+1}h4v1h1v3h-1v1h-3v-1h-1Z`,'#a32151')+path(`M${x-1} ${y+1}h2v3h-2Z`,'#ee4e79')+path(`M${x-1} ${y+1}h1v1h-1Z`,'#ffd2d8');
}
const paper={
 peppermint:[
  ['#f477b0','#d7478e','#8d305e','#ffd4e7'],['#fff1d8','#e4c9ac','#ac7c7d','#fffbee'],
  ['#91d6b5','#5fa68c','#37696a','#dcf5d8'],['#f6c1cb','#dc95b0','#a7618b','#ffe8df'],['#dc669a','#b63d78','#732c5f','#ffc4df']
 ],
 royale:[
  ['#c93f65','#9d214c','#5b1e39','#ff939b'],['#398a69','#20624f','#173e3a','#8ec59a'],
  ['#f1e5c6','#cbb99d','#8c7777','#fff8df'],['#cb7097','#a24072','#692b52','#f5b5cd'],['#267b67','#155545','#173833','#72bea0']
 ],
 snowqueen:[
  ['#a0d4ee','#65a6ce','#41638d','#e8faff'],['#f0b7ce','#ca85af','#885c88','#ffe8ef'],
  ['#e3e8f1','#b5bed5','#78849e','#ffffff'],['#aedee2','#78b4c7','#4e789b','#e9ffff'],['#b1c3ec','#8199c7','#57688e','#ecedff']
 ]
};
function stripes(color){
 return path('M8 37h4v2h-2v2H8ZM15 36h3v3h-3v3h-3v3H8v-3h3v-3h4ZM31 36h3v3h-3v3h-3v-3h3ZM8 51h3v-3h3v-3h3v3h-3v3h-3v3H8ZM28 49h3v-3h3v3h-3v3h-3ZM28 57v-3h3v-3h3v3h-3v3Z',color);
}
function checks(color){
 return path('M9 37h7v5H9ZM16 42h4v5h-4ZM9 47h7v5H9ZM16 52h4v4h-4ZM28 37h6v5h-6ZM28 47h6v5h-6ZM40 35l3-2v5l-3 2ZM44 39l3-2v5l-3 2ZM40 45l3-2v5l-3 2Z',color,' opacity=".58"');
}
function festiveGift(theme,index){
 const p=paper[theme][index],bowName=theme==='snowqueen'?(index===2?'pink':'silver'):theme==='royale'?(index===2?'ruby':index===4?'green':'gold'):(index===1||index===3?'gold':'pink');
 const r=ribbon[bowName],colors=[...p,r[0],r[1],r[2]],finish=candyPaperFinish(colors);
 for(const key of Object.keys(finish))finish[key]=recolorRibbon(finish[key],r);
 let pattern='',trim='';
 if(theme==='peppermint'){
  pattern=index===1?stripes('#e64d91'):index===2||index===4?checks('#fff1d9'):holly(14,44)+holly(31,51)+cross(31,40,'#fff4d4');
  trim=path('M8 56H19v1H8ZM28 56h6v1h-6Z','#ffe6dc');
 }else if(theme==='royale'){
  pattern=index===1||index===4?path('M10 36h2v20h-2ZM31 36h2v20h-2ZM8 41h12v2H8ZM28 41h6v2h-6ZM8 51h12v2H8ZM28 51h6v2h-6Z','#a84454')+path('M15 36h1v20h-1ZM8 46h12v1H8ZM28 46h6v1h-6Z',gold[2]):index===2?holly(14,44)+holly(31,51):star(14,44)+cross(31,42,gold[1])+cross(31,52,gold[2]);
  trim=path('M8 37h1v18h9v1H8ZM33 37h1v19h-5v-1h4ZM40 34h1v18l6-3v1l-7 4Z',gold[2]);
 }else{
  pattern=snowflake(14,43,index===2?'#6595bc':'#f9fcff')+snowflake(31,49,index===2?'#8facce':'#f9fcff');
  trim=path('M8 52h2v-2h2v2h2v2h2v-2h2v2h2v2h-4v-1h-3v-2h-2v1H8ZM28 54h2v-2h2v-2h2v2h1v4h-2v-2h-2v2h-3Z','#f9fcff')+path('M8 56h12v1H8ZM28 57h6v-1h-6Z','#c9e7f3');
 }
 const crystal=theme==='snowqueen'&&index%2===0?path('M30 19h2v2h2v2h-2v2h-2v-2h-2v-2h2Z','#6399c5')+path('M30 20h1v2h2v1h-2v1h-1v-2h-1v-1h1Z','#f7ffff'):'';
 const bow=recolorRibbon(candyBowFrames(candyTiedBow()+crystal),r);
 return giftSVG(index,{colors,pattern,trim,...finish,bow,unwrap:true}).replace('<svg','<svg data-holiday-object="gift"');
}

// Five surfaces share geometry but vary their pigment, carved motifs and metal.
// Palette order is highlight, light, middle, shade, deep edge.
const baubles=[
 ['#ffe0f0','#f690c0','#dd559a','#a3306c','#622644'],
 ['#c7f4d7','#65c49d','#298a70','#195b51','#173a36'],
 ['#fff9e9','#f3dfc7','#d8b8a8','#ac8187','#705064'],
 ['#defcf0','#9bdec5','#59b7a7','#347b83','#285166'],
 ['#ffd7d6','#f06c92','#cb375f','#8d274d','#56273f']
];
function ornament(index){
 const [shine,light,base,shade,deep]=baubles[index];
 const cap=path('M24 2h8v2h3v8h-3v3h-8v-3h-3V4h3Z','#443038')+path('M25 3h6v2h2v5h-2V6h-6v5h-2V5h2Z',gold[2])+path('M25 3h5v1h-5ZM24 5h1v4h-1Z',gold[0])+path('M21 11h14v2h2v5H19v-5h2Z','#805139')+path('M21 12h14v5H21Z',gold[2])+path('M22 12h3v5h-3ZM29 12h2v5h-2Z',gold[0])+path('M33 12h2v5h-2Z',gold[3]);
 const top=path('M20 16H36v2h6v4h4v5h3v5h2v5H5v-5h2v-5h3v-5h4v-4h6Z','#342233')+
 path('M20 18H36v2h6v4h3v4h3v8H8v-8h3v-4h4v-4h5Z',deep)+
 path('M20 18H34v2h7v4h3v5h2v7H9v-7h3v-5h4v-4h4Z',base)+
 path('M20 19H32v2h6v4h3v9H11v-6h3v-4h3v-3h3Z',light)+
 path('M34 20h5v3h4v5h2v8h-5v-9h-3v-4h-3Z',shade)+path('M43 29h3v7h-3ZM12 32h2v4h-2Z',deep)+
 path('M20 20h6v2h-6v2h-3v3h-3v4h-2v-6h3v-3h5Z',shine);
 const lower=path('M5 36H51v7h-2v5h-3v5h-4v4h-6v3H20v-3h-6v-4h-4v-5H7v-5H5Z','#342233')+
 path('M8 36H48v7h-2v5h-3v4h-5v4H20v-2h-5v-4h-4v-5H9v-4H8Z',deep)+
 path('M9 36H45v7h-2v5h-4v5h-6v3H21v-2h-5v-4h-4v-5h-2Z',shade)+
 path('M11 36H42v6h-3v5h-4v5H21v-2h-5v-4h-3v-5h-2Z',base)+
 path('M12 38h7v4h-3v3h-2v-3h-2ZM19 48h3v3h10v2H21v-2h-2Z',light)+path('M18 51h2v2h6v2h-6v-1h-2Z',shine);
 const motif=(x,y)=>index===1?path(`M${x} ${y-5}h2v2h2v2h2v2h-2v2h-2v2h-2v-2h-2v-2h-2v-2h2v-2h2Z`,gold[3])+path(`M${x} ${y-3}h2v2h2v2h-2v2h-2v-2h-2v-2h2Z`,gold[1])+path(`M${x} ${y-1}h2v2h-2Z`,shade):index===4?star(x,y):snowflake(x,y,gold[1]);
 const seam=path('M5 34h3v1h8v1h24v-1h8v-1h3v3h-4v1H9v-1H5Z','#6b4131')+
 path('M7 35h2v1h7v1h24v-1h7v-1h2v1h-3v1H10v-1H7Z',gold[2])+
 path('M9 35h7v1h24v-1h7v1h-6v1H15v-1H9Z',gold[0])+path('M10 37h36v1H10Z',gold[3]);
 const latch=path('M25 32h6v2h2v5h-2v2h-6v-2h-2v-5h2Z','#59382f')+
 path('M25 33h6v2h1v3h-1v2h-6v-2h-1v-3h1Z',gold[3])+
 path('M25 34h6v4h-6Z',gold[2])+path('M25 34h6v1h-6ZM25 35h1v2h-1Z',gold[0])+
 path('M27 35h2v2h-2Z','#956333')+path('M27 35h1v1h-1Z',gold[1])+path('M26 38h4v1h-4Z',gold[3]);
 const interior=path('M15 30h26v2h5v3h2v6h-5v3H13v-3H8v-6h2v-3h5Z','#442435')+
 path('M16 31h24v2h5v3h1v4h-5v2H15v-2h-5v-4h1v-3h5Z',shade)+
 path('M18 33h20v2h5v4h-6v2H19v-2h-6v-4h5Z','#281a2b')+
 path('M15 39h6v1h15v-1h6v1h-5v2H20v-1h-5Z',base)+path('M14 32h5v1h-5ZM37 32h5v1h-5Z',gold[2]);
 const upperRim=path('M8 34h40v2h-5v2H13v-2H8Z','#60382e')+path('M10 34h36v1H10Z',gold[1])+path('M14 36h28v1H14Z',gold[3]);
 const lowerRim=path('M8 35h5v-1h30v1h5v4h-5v1H13v-1H8Z','#674037')+
 path('M11 36h5v-1h24v1h5v2h-5v1H16v-1h-5Z',gold[2])+path('M15 36h26v2H15Z','#432432')+
 path('M11 36h4v1h-4ZM16 38h24v1H16Z',gold[0]);
 const topFinish=path('M37 22h2v2h2v3h-2v-2h-2Z',base)+path('M44 30h1v4h-1Z',light);
 const lowerFinish=path('M16 49h2v3h4v2h10v1H21v-2h-4v-2h-1Z',light)+path('M22 54h7v1h-7Z',shine);
 return shell('ornament',shadow()+group('holiday-interior',fuller(interior,1.06),' opacity="0"')+
 group('holiday-lower',fuller(lower+lowerFinish+motif(28,46)+cross(16,42,gold[1])+cross(40,43,gold[2])+group('holiday-inner-rim holiday-rim-lower',lowerRim,' opacity="0"'),1.06))+
 group('holiday-upper',fuller(top+topFinish+motif(28,27)+cross(15,31,gold[1])+cross(41,29,gold[2])+group('holiday-glint',path('M18 23h4v2h-4v2h-3v3h-2v-4h3v-2h2Z','#fffdf2')+path('M25 21h2v2h-2Z',shine))+group('holiday-inner-rim holiday-rim-upper',upperRim,' opacity="0"'),1.06)+cap)+
 group('holiday-seam',fuller(seam,1.06))+group('holiday-latch',fuller(latch,1.06)));

}

function stocking(index){
 const [shine,light,base,shade,deep]=baubles[index],cream=['#fff8e7','#f1dec2','#d8b89f','#a88180'];
 // The cloth continues under the cuff. It remains attached as the fabric
 // compresses and the mouth opens, instead of exposing a floating trim piece.
 const neck=path('M19 14h25v14H19Z',deep)+path('M21 14h20v13H21Z',base)+
 path('M22 14h4v12h-4ZM28 15h3v11h-3Z',light)+path('M38 14h3v13h-3ZM20 15h1v10h-1Z',shade)+
 path('M23 15h1v10h-1Z',shine);
 const body=path('M19 17H45v24h-2v6h-4v5H29v3h-6v3H11v-2H7v-4H4v-9h3v-4h5v-4h5v-5h2Z','#342233')+
 path('M21 20H43v20h-2v6h-4v4H27v3h-6v3H12v-2H8v-4H6v-6h3v-4h5v-4h5v-5h2Z',deep)+
 path('M21 20H40v20h-3v6h-6v4h-8v3H11v-2H8v-6h4v-4h6v-5h3Z',base)+
 path('M22 22h14v11h-3v8h-8v5H13v-4h6v-5h3Z',light)+path('M22 22h3v11h-2v4h-3v-5h2ZM15 42h5v2h-5Z',shine)+
 path('M37 22h3v18h-3v6h-6v3h-6v-2h6v-5h4v-6h2Z',shade)+
 path('M25 45h7v-2h3v2h-3v2h-7ZM20 49h5v-1h4v2h-6v1h-3Z',shade)+
 path('M25 46h6v1h-6ZM21 50h4v1h-4Z',base)+
 path('M37 39h5v6h-3v4h-7v-3h2v-4h3Z',cream[3])+path('M38 40h3v4h-3v4h-4v-2h2v-3h2Z',cream[1])+path('M38 40h2v2h-2v2h-2v-1h1v-2h1Z',cream[0])+
 path('M35 42h1v2h-1ZM32 46h1v2h-1Z',gold[1]);
 const toe=path('M9 42h4v2h4v4h2v7h-7v-2H8v-4H6v-4h3Z',cream[3])+
 path('M9 43h4v2h3v4h1v4h-5v-2H9v-3H7v-3h2Z',cream[1])+
 path('M9 43h3v2h3v2h-5v-1H8v-1h1Z',cream[0])+path('M12 49h4v4h-3v-2h-1Z',cream[2])+
 path('M10 50h2v2h4v1h-4v-1h-2Z',cream[3])+path('M8 45h1v3H8ZM10 46h2v1h-2Z','#fffdf3')+
 path('M14 42h2v2h-2ZM17 46h1v2h-1ZM18 50h1v2h-1Z',gold[1]);
 const decoration=index===1||index===4?path('M22 24h4v2h-4ZM22 29h5v-3h5v-3h6v3h-5v3h-5v3h-6ZM21 36h5v-3h5v-3h5v3h-5v3h-5v3h-5Z',cream[0]):index===2?star(30,32):snowflake(30,32,cream[0])+cross(23,25,gold[1]);
 const loop=path('M39 4h7v2h3v7h-3v5h-5v-3h2v-3h2V8h-4v4h-3V6h1Z','#53343c')+path('M40 5h5v2h2v5h-2v4h-2v-2h2V8h-5v3h-1V7h1Z',gold[2])+path('M40 5h4v1h-3v2h-1Z',gold[0]);
 const cuff=path('M20 10h5V9h8v1h7v1h5v3h3v7h-3v3h-7v1H22v-1h-6v-3h-2v-7h3v-3h3Z','#48313a')+
 path('M20 11h5v-1h7v1h7v1h5v3h2v5h-3v3h-7v1H23v-1h-6v-3h-1v-5h3v-3h1Z',cream[2])+
 path('M20 11h6v1h7v-1h6v2h5v5h-4v3h-7v1h-9v-2h-6v-5h2Z',cream[1])+
 path('M21 12h5v1h6v-1h6v2h5v2h-4v3h-5v1h-9v-1h-5v-3h-2v-1h3Z',cream[0])+
 path('M23 12h4v1h7v-1h4v2h-5v1h-6v-1h-4Z',cream[3])+
 path('M18 18h4v2h4v2h-4v-1h-4ZM36 21h5v-3h4v2h-2v3h-7Z',cream[3])+
 path('M22 17h3v2h-3ZM32 17h3v2h-3ZM40 14h3v2h-3Z','#fffdf3')+
 path('M17 15h3v2h-2v2h-1ZM25 20h4v1h-2v2h-2ZM35 17h3v2h-3Z',cream[2])+
 path('M19 15h2v2h-2ZM27 20h2v1h-2ZM36 17h1v1h-1Z',cream[0]);
 const mouth=path('M23 12h15v1h5v2h2v5h-4v2H22v-2h-4v-5h2v-2h3Z',deep)+
 path('M24 13h13v1h5v2h1v2h-4v2H23v-2h-3v-2h1v-2h3Z','#302235')+
 path('M23 13h4v1h-4ZM36 13h4v1h-4Z',cream[2])+path('M23 19h16v1H23Z',shade);
 const frontLip=path('M15 17h3v2h5v1h13v-1h6v-2h5v5h-3v2h-7v1H22v-1h-6v-3h-1Z','#48313a')+
 path('M17 18h2v2h5v1h12v-1h6v-2h3v3h-3v2h-7v1H23v-1h-6Z',cream[2])+
 path('M18 18h2v2h5v1h9v-1h7v-2h3v2h-3v2h-7v1H24v-1h-6Z',cream[1])+
 path('M19 19h2v1h5v1h7v1h-8v-1h-4v-1h-2ZM36 20h5v1h-5Z',cream[0]);
 const surprise=star(29,21,gold[0],gold[1],gold[3])+cross(20,24,'#fff7dd')+cross(37,23,'#ffbfd9');
 return shell('stocking',shadow()+group('holiday-fabric',
 group('holiday-body',group('holiday-neck',neck)+body+decoration+group('holiday-toe',toe))+
 group('holiday-cuff',loop+cuff+group('holiday-mouth',mouth,' opacity="0"')+group('holiday-surprise',surprise,' opacity="0"')+group('holiday-cuff-front',frontLip))));
}

function miniature(index){
 if(index===1)return path('M27 15h3v5h2v3h5v-2h4v4h-4v3h-5v3h5v3h4v4h-4v-2h-5v3h-2v5h-3v-5h-2v-3h-5v2h-4v-4h4v-3h5v-3h-5v-3h-4v-4h4v2h5v-3h2Z','#4e71a6')+
  path('M28 16h1v8h3v1h6v-2h2v1h-4v2h-6v5h6v3h4v2h-2v-1h-6v-2h-3v9h-1v-9h-3v2h-6v1h-2v-2h4v-3h6v-5h-6v-2h-4v-1h2v2h6v-1h3Z','#bce5ff')+
  path('M28 17h1v10h-1ZM20 24h6v2h-2v-1h-4ZM31 30h3v2h3v1h-4v-1h-2ZM28 32h1v8h-1Z','#ffffff')+path('M27 28h3v3h-3Z','#f3ffff');
 if(index===2||index===3)return path('M26 37h5v9h-5Z','#654333')+path('M27 38h2v7h-2Z','#b97c47')+
  path('M27 16h3v4h3v4h3v4h3v4h4v5h3v5H12v-5h3v-5h4v-4h3v-4h3v-4h2Z','#214b42')+
  path('M27 19h3v4h3v5h3v4h4v5h3v3H15v-3h4v-5h3v-4h3v-5h2Z','#3c8a62')+
  path('M27 20h2v5h-3v5h-4v4h-4v3h-2v2h-1v-2h4v-5h3v-4h3v-5h2Z','#7ab881')+
  path('M31 27h3v4h4v3h3v5h-8v-2h4v-3h-3v-3h-3Z','#276a55')+
  path('M25 24h6v2h3v2h-6v-1h-5v-1h2ZM20 33h5v2h6v-1h5v2h4v2h-9v-1h-7v-1h-6v-1h2Z','#eefbdf')+
  path('M24 29h3v3h-3ZM34 37h3v3h-3ZM21 38h3v3h-3Z','#bd315b')+path('M24 29h2v1h-2ZM34 37h2v1h-2ZM21 38h2v1h-2Z','#ffabb8')+star(28,15,gold[0],gold[1],gold[3]);
 return path('M18 29h-2v-3h-2v2h-2v2h4v3h4ZM37 29h2v-3h2v2h2v2h-4v3h-4Z','#79513d')+
  path('M22 28h13v3h4v5h1v7h-3v3H20v-3h-3v-7h1v-5h4Z','#667c9d')+
  path('M23 29h11v3h3v4h1v6h-3v2H21v-2h-2v-7h2v-4h2Z','#d6e8ee')+
  path('M23 30h7v3h-3v8h-5v-2h-2v-4h2v-3h1Z','#fffdf0')+
  path('M22 18h12v2h3v9h-3v3H22v-3h-3v-9h3Z','#68718c')+path('M23 19h10v2h2v7h-3v2h-9v-2h-2v-7h2Z','#e6eef2')+
  path('M23 20h6v2h-3v6h-3v-2h-1v-4h1Z','#ffffff')+
  path('M24 23h2v2h-2ZM30 23h2v2h-2Z','#252c47')+path('M27 25h5v1h-3v1h-2Z','#ef9a43')+
  path('M21 16h3v-3h5v-2h5v3h3v4h-4v1H21Z','#6c2944')+path('M24 14h5v-2h4v3h2v2H23Z','#d24770')+path('M25 14h3v-1h3v1h-2v1h-4Z','#f996ac')+
  path('M21 18h14v3H21ZM35 15h4v4h-4Z','#e7e6ed')+path('M22 18h12v1H22ZM36 15h2v1h-2Z','#ffffff')+
  path('M21 29h14v4h-3v7h-4v-8h-7Z','#a92d58')+path('M22 29h11v2H22ZM29 32h2v6h-2Z','#ef7593')+
  path('M24 35h2v2h-2ZM24 40h2v2h-2Z','#35435d');
}
function globe(index){
 const palettes=[
  ['#e2fbff','#a7dbef','#7eb6d8','#5580ad','#344866'],['#fff0f3','#edb5d1','#ca8fb4','#a36e99','#5f4264'],
  ['#fff9ed','#eedac7','#d4b9aa','#aa8d91','#695368'],['#e5fff7','#b2e3d7','#80bfb7','#5b909b','#36556c'],
  ['#f4edff','#c7cbe7','#a1acce','#7a88b2','#495779']
 ];
 const [shine,light,base,shade,deep]=palettes[index],metal=index===1?ribbon.pink:index===2?ribbon.gold:ribbon.silver;
 const glass=path('M20 4H36v2h6v4h4v5h3v7h2v13h-2v7h-4v5h-7v3H18v-3h-7v-5H7v-7H5V22h2v-7h4v-5h4V6h5Z','#2c304c')+
 path('M20 6H36v2h5v4h4v5h2v7h2v10h-2v7h-4v4h-6v3H19v-3h-6v-4H9v-7H7V24h2v-7h4v-5h4V8h3Z',deep)+
 path('M20 7H35v2h5v4h4v5h2v7h1v9h-2v7h-4v4h-5v2H20v-2h-6v-4h-3v-7H9V24h2v-7h3v-4h4V9h2Z',base)+
 path('M21 8H34v2h5v4h3v6h2v14h-3v7h-5v4H21v-2h-6v-5h-3V23h2v-7h3v-4h4Z',light)+
 path('M38 12h3v4h3v8h2v10h-2v7h-4v4h-4v-2h4v-5h2V22h-2v-6h-2Z',shade)+
 path('M20 7h14v1H21v2h-4v3h-3v4h-2v7h-2v-7h2v-5h4V9h4Z',shine)+
 path('M17 23h1v1h-1ZM38 19h1v1h-1ZM40 32h1v1h-1ZM20 39h1v1h-1ZM34 41h1v1h-1Z','#fffcf5');
 const reflection=path('M18 12h6v2h-4v3h-3v4h-3v-5h2v-2h2ZM12 25h2v5h-2ZM26 10h2v2h-2Z','#fffefa')+
 path('M20 10h5v1h-5v2h-3v3h-2v-2h2v-3h3ZM43 28h2v6h-1v4h-2v2h-2v-2h2v-5h1Z',shine)+
 path('M14 39h2v3h4v2h-3v-1h-2v-2h-1ZM20 45h6v1h-6Z',light);
 const glow=path('M20 15h16v3h5v5h3v11h-3v5h-5v3H20v-3h-5v-5h-3V23h3v-5h5Z',shine)+
 path('M23 19h10v3h5v5h2v5h-2v5h-5v2H23v-2h-5v-5h-2v-5h2v-5h5Z','#fffdf2');
 const floor=path('M13 41h5v2h7v-2h8v1h7v-1h3v4h-6v3H20v-2h-6Z','#bed7e8')+path('M14 41h4v2h8v-1h7v1h7v-1h2v3h-6v1H20v-1h-6Z','#f9fded');
 const snowLip=path('M14 44h4v1h6v-1h5v1h9v-1h4v1h-5v2H20v-1h-6Z','#f8fff5')+path('M20 47h17v1H20Z',shine);
 const snow=[[18,21],[34,17],[38,25],[17,33],[22,38],[38,36],[33,40],[20,29],[30,19],[37,32]].map(([x,y],i)=>path(`M${x} ${y}h${i%3?1:2}v${i%3?1:2}h-${i%3?1:2}Z`,i%3?'#fffcf5':shine,` class="holiday-snow" data-snow-index="${i}"`)).join('');
 const baseArt=path('M14 46h28v3h4v4h2v7H8v-7h2v-4h4Z','#373148')+
 path('M14 47h28v3h2v4h2v4H10v-4h2v-4h2Z',metal[4])+
 path('M14 48h28v3h-2v3h4v3H12v-3h3v-3h-1Z',metal[2])+
 path('M15 49h25v2H15ZM12 54h7v3h-7ZM35 54h8v3h-8Z',metal[0])+
 path('M16 49h23v1H16ZM13 54h3v2h-3ZM37 54h4v1h-4Z',metal[1])+
 path('M17 52h22v1H17ZM11 58h34v1H11Z',metal[3])+
 path('M14 47h28v1H14ZM14 51h28v1H14ZM10 57h2v2h32v-2h2v3H10Z',metal[4])+
 path('M12 53h1v3h-1ZM16 48h22v1H16ZM35 55h7v1h-7Z',metal[1])+
 path('M18 56h5v1h-5ZM33 56h3v1h-3Z',metal[3])+snowflake(28,54,metal[1]);
 return shell('globe',shadow()+fuller(group('holiday-glass',glass)+group('holiday-reveal-glow',glow,' opacity="0"')+
 group('holiday-miniature',floor+miniature(index)+group('holiday-snow-bed',snowLip))+snow+group('holiday-reflection holiday-glass-glint',reflection,' opacity="1"')+group('holiday-base',baseArt)));
}

export function holidayGiftSVG(themeId,index=0){
 const theme=normalizeHuntTheme(themeId),color=variant(index);
 if(theme==='candy')return activeGiftSVG(color);
 if(paper[theme])return festiveGift(theme,color);
 if(theme==='ornaments')return ornament(color);
 if(theme==='stockings')return stocking(color);
 return globe(color);
}
