// Presentation only. Themes share prize rules, pacing and the permanent display.
export const pinataTheme=value=>value==='christmas'?'christmas':'birthday';
export const PINATA_THEMES={
 birthday:{
  label:'Birthday Royalty',title:'Birthday Piñata Party',eyebrow:'BIRTHDAY PIÑATA',bonusTitle:'Birthday bonus energy ✦',
  crown:'./assets/pinata/birthday-royalty-v4.png',bat:'./assets/pinata/royalty-bat-v5.png',candy:'./assets/pinata/royalty-candy-v5.png',
  winTitles:['BIRTHDAY WIN!','A ROYAL WIN!','GRAND ROYAL!'],tierLabels:['Birthday','Royal','Grand Royal'],
  rewardLabels:{cash:'CASH WIN!',multiply:'ROYAL MULTIPLIER',extra:'ENCORE!'}
 },
 christmas:{
  label:'Christmas Royalty',title:'Christmas Piñata Party',eyebrow:'CHRISTMAS PIÑATA',bonusTitle:'Christmas bonus energy ✦',
  crown:'./assets/pinata/christmas-crown-v1.png',bat:'./assets/pinata/christmas-bat-v1.png',candy:'./assets/pinata/christmas-candy-v1.png',
  winTitles:['CHRISTMAS WIN!','A ROYAL CHRISTMAS!','GRAND CHRISTMAS!'],tierLabels:['Christmas','Royal Christmas','Grand Christmas'],
  rewardLabels:{cash:'FESTIVE CASH!',multiply:'CHRISTMAS MULTIPLIER',extra:'CHRISTMAS ENCORE!'}
 }
};
