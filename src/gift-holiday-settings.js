// Optional for historical settings; explicit candy is a deliberate return to
// the original birthday game and survives shared-save compatibility merging.
export const GIFT_HOLIDAY_THEME_IDS=Object.freeze(['candy','peppermint','royale','snowqueen','ornaments','stockings','globes']);
export function validateGiftHolidayTheme(value){
 if(value===undefined)return undefined;
 if(!GIFT_HOLIDAY_THEME_IDS.includes(value))throw Error('Choose an available Christmas look or Original birthday.');
 return value;
}
