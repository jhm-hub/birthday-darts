import {HUNT_THEMES,holidayTheme,normalizeHuntTheme} from './gift-hunt-holiday-art.js';

export function fillGiftThemes(select){
 select.replaceChildren(...HUNT_THEMES.map(theme=>new Option(theme.id==='candy'?'Original Birthday · Candy Confetti':theme.name,theme.id)));
}
export function giftThemeName(value){return normalizeHuntTheme(value)==='candy'?'Original Birthday':holidayTheme(value).name;}
export function giftThemeAction(value){return normalizeHuntTheme(value)==='candy'?'Unwrap for me':holidayTheme(value).object==='gift'?'Unwrap for me':'Open for me';}
export function isHolidayGift(widget){return !!widget?.holidayTheme&&normalizeHuntTheme(widget.holidayTheme)!=='candy';}
