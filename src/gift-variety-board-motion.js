import {giftCellMotion,giftArrivalCount,giftArrivalDelay,GIFT_ARRIVAL_MS,BONUS_MOTION_MS} from './gift-bonus-motion.js';
import {giftIntroCell,giftIntroDelay,giftIntroWaveCount,GIFT_INTRO_MS,GIFT_INTRO_POP_MS,GIFT_INTRO_LAND} from './gift-intro-motion.js';

const WIDTH=396,HEIGHT=326,ORIGINAL_HEIGHT=314;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const dimension=(value,fallback=3,maxDimension=5)=>Number.isInteger(value)&&value>=3&&value<=maxDimension?value:fallback;
export const VARIETY_BOARD_REFLOW_MS=260;
export const VARIETY_BOARD_EXPANSION_MS=BONUS_MOTION_MS;
export const VARIETY_INTRO_CONTACTS=Object.freeze({
 first:Math.round(GIFT_INTRO_POP_MS*GIFT_INTRO_LAND),
 last:Math.round(giftIntroDelay(4,giftIntroWaveCount(3,3))+GIFT_INTRO_POP_MS*GIFT_INTRO_LAND),
 end:GIFT_INTRO_MS,
});

function expansionDimensions(flight,round,maxDimension=5){
 if(!flight)return null;
 const size=(value,fallback)=>dimension(value,fallback,maxDimension);
 const fromRows=size(flight.rowsBefore??flight.beforeRound?.rows,size(round?.rows));
 const fromCols=size(flight.colsBefore??flight.beforeRound?.cols,size(round?.cols));
 const rows=size(flight.rowsAfter,size(round?.rows,fromRows));
 const cols=size(flight.colsAfter,size(round?.cols,fromCols));
 return {fromRows,fromCols,rows,cols};
}

function arrivalRank(row,col,{fromRows,fromCols,rows,cols}){
 const extraRows=rows-fromRows,extraCols=cols-fromCols;
 if(!extraCols)return (row-fromRows)*cols+col;
 if(!extraRows)return (col-fromCols)*rows+row;
 // The two edges arrive together in waves. Their shared corner cells follow
 // once, even when a single grant adds more than one row or column.
 if(row>=fromRows&&col>=fromCols)return Math.max(extraRows*fromCols,extraCols*fromRows)+(row-fromRows)*extraCols+col-fromCols;
 return row>=fromRows?(row-fromRows)*fromCols+col:(col-fromCols)*fromRows+row;
}

function expansionLayout(dimensions){
 if(!dimensions)return null;
 const {fromRows,fromCols,rows,cols}=dimensions;
 if(rows<fromRows||cols<fromCols||rows===fromRows&&cols===fromCols)return null;
 const arrivals=[];
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  if(row>=fromRows||col>=fromCols)arrivals.push({row,col,rank:arrivalRank(row,col,dimensions)});
 }
 const count=1+Math.max(...arrivals.map(cell=>cell.rank));
 return {...dimensions,count,arrivals:arrivals.map(cell=>({...cell,delay:giftArrivalDelay(cell.rank,count)}))};
}

/** Milliseconds after revealAt, derived from the same arrival poses as the art. */
export function varietyExpansionContactTimes(flight,{maxDimension=5}={}){
 const layout=expansionLayout(expansionDimensions(flight,undefined,maxDimension===6?6:5));
 if(!layout)return null;
 const delays=layout.arrivals.map(cell=>cell.delay),contact=.44*GIFT_ARRIVAL_MS;
 return {first:Math.round(Math.min(...delays)+contact),last:Math.round(Math.max(...delays)+contact)};
}

/** Future growth stays concealed; only the Choice Lab opts into a sixth edge. */
export function varietyBoardMotion(round,flight,time,{reduced=false,maxDimension=5}={}){
 const limit=maxDimension===6?6:5,size=(value,fallback)=>dimension(value,fallback,limit);
 const idle={intro:null,expansion:null,active:false,rows:size(round?.rows),cols:size(round?.cols),unrevealed:false};
 if(!round||!Number.isFinite(time))return idle;
 const dimensions=expansionDimensions(flight,round,limit),revealAt=flight?.revealAt;
 const hasReveal=Number.isFinite(revealAt),unrevealed=!!flight&&hasReveal&&time<revealAt;
 const rows=unrevealed?dimensions.fromRows:dimensions?.rows??idle.rows;
 const cols=unrevealed?dimensions.fromCols:dimensions?.cols??idle.cols;
 const introAge=time-round.startedAt,first=round.opened?.[0];
 const intro=!reduced&&round.completedAt==null&&Number.isFinite(introAge)&&introAge>=0&&introAge<GIFT_INTRO_MS?{
  age:introAge,rows:size(first?.rowsBefore,rows),cols:size(first?.colsBefore,cols),
  selected:flight?.cell??first?.cell??null,
 }:null;
 const age=time-revealAt,layout=!unrevealed&&hasReveal?expansionLayout(dimensions):null;
 const expansion=layout&&age>=0&&age<VARIETY_BOARD_EXPANSION_MS&&!reduced?{
  ...layout,age,reduced:false,expansion:true,
  // Actual dimensions, rather than the prize label, determine which edges move.
  kind:layout.rows>layout.fromRows?(layout.cols>layout.fromCols?'extra':'row'):'column',
  move:smooth(age/VARIETY_BOARD_REFLOW_MS),
 }:null;
 return {intro,expansion,active:!!intro||!!expansion,rows,cols,unrevealed};
}

function restingCell(row,col,rows,cols){
 return {left:col*WIDTH/cols,top:row*HEIGHT/rows,width:WIDTH/cols,height:HEIGHT/rows,
  x:0,y:0,sx:1,sy:1,opacity:1,spark:0,radius:0,newCell:false};
}

/** Original welcome/arrival poses adapted to the prototype's taller board. */
export function varietyBoardCell(row,col,rows,cols,motion){
 const visibleRows=motion?.rows??rows,visibleCols=motion?.cols??cols;
 // Defensive concealment also holds if a caller already created future cells.
 if(row>=visibleRows||col>=visibleCols)return {...restingCell(row,col,rows,cols),opacity:0};
 let result=restingCell(row,col,visibleRows,visibleCols);
 const expansion=motion?.expansion;
 if(expansion){
  const isNew=row>=expansion.fromRows||col>=expansion.fromCols;
  if(!isNew&&expansion.move<1){
   const original=giftCellMotion(row,col,visibleRows,visibleCols,expansion);
   result={...result,left:original.left,top:original.top*HEIGHT/ORIGINAL_HEIGHT,width:original.width,height:original.height*HEIGHT/ORIGINAL_HEIGHT};
  }else if(isNew){
   const arrival=expansion.arrivals.find(cell=>cell.row===row&&cell.col===col);
   // Reuse the original monotone cubic poses without inferring the old board
   // from a bonus name. Adjust only the per-cell clock for the actual new edges.
   const originalRank=expansion.kind==='row'?col:expansion.kind==='column'?row:row>=expansion.fromRows&&col>=expansion.fromCols?Math.max(expansion.fromRows,expansion.fromCols):row>=expansion.fromRows?col:row;
   const originalDelay=giftArrivalDelay(originalRank,giftArrivalCount(expansion.kind,visibleRows,visibleCols));
   const original=giftCellMotion(row,col,visibleRows,visibleCols,{...expansion,age:expansion.age-arrival.delay+originalDelay});
   const radiusScale=Math.min(result.width,result.height)/Math.min(result.width,ORIGINAL_HEIGHT/visibleRows);
   result={...result,x:original.x||0,y:original.y*HEIGHT/ORIGINAL_HEIGHT||0,sx:original.sx,sy:original.sy,
    opacity:original.opacity,spark:original.spark,radius:original.radius*radiusScale,newCell:true};
  }
 }
 const intro=giftIntroCell(row,col,motion?.intro);
 if(motion?.intro){
  result.y+=intro.y*HEIGHT/ORIGINAL_HEIGHT;
  result.sx*=intro.scale;result.sy*=intro.scale;result.opacity*=intro.opacity;
  if(intro.spark>result.spark){result.spark=intro.spark;result.radius=Math.min(result.width,result.height)*intro.radius;}
 }
 return result;
}
