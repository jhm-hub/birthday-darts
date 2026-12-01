import {HUNT_THEMES,holidayTheme,holidayGiftSVG,normalizeHuntTheme} from './gift-hunt-holiday-art.js';

/** A visual preference only: no access to the board, rewards or random source. */
export function createHolidayControls({themeId='ornaments',onChange=()=>{}}={}){
 const picker=document.querySelector('#holiday-themes');
 if(!picker)return;
 const cards=new Map();
 for(const theme of HUNT_THEMES.filter(theme=>theme.id!=='candy')){
  const button=document.createElement('button');button.type='button';button.className='holiday-theme';button.dataset.themeChoice=theme.id;
  const art=document.createElement('span');art.className='holiday-theme-art';art.setAttribute('aria-hidden','true');art.innerHTML=holidayGiftSVG(theme.id,0);
  const copy=document.createElement('span'),name=document.createElement('strong'),letter=document.createElement('small');
  letter.textContent='CONCEPT '+theme.letter;name.textContent=theme.name;copy.append(letter,name);button.append(art,copy);
  button.addEventListener('click',()=>select(theme.id));picker.append(button);cards.set(theme.id,button);
 }
 const original=document.querySelector('#holiday-original');cards.set('candy',original);original.addEventListener('click',()=>select('candy'));
 function paint(id){
  const theme=holidayTheme(id);document.body.dataset.holidayTheme=id;
  for(const [key,button]of cards)button.setAttribute('aria-pressed',String(key===id));
  document.querySelector('#holiday-name').textContent=theme.name;
  document.querySelector('#holiday-description').textContent=theme.description;
  document.querySelector('#holiday-copy-status').textContent='';
  document.querySelector('#hunt-open').textContent='Open a surprise';
 }
 function select(id){
  themeId=normalizeHuntTheme(id);paint(themeId);
  const url=new URL(location.href);url.searchParams.set('theme',themeId);
  history.replaceState(null,'',url);onChange(themeId);
 }
 document.querySelector('#holiday-copy').addEventListener('click',async()=>{
  const url=new URL(location.href);url.searchParams.set('theme',themeId);
  const status=document.querySelector('#holiday-copy-status');
  try{await navigator.clipboard.writeText(url.href);status.textContent='Demo link copied.';}
  catch{status.textContent='Copy the address from your browser to share this theme.';}
 });
 paint(themeId);
}
