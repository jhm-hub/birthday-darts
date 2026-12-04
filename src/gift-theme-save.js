// Serial saves preserve their accepted revision. Loading latest invalidates
// queued choices, without touching the game round or cancelling a server write
// that has already begun.
export function createGiftThemeSaveQueue(save){
 let version=0,target=null,pending=Promise.resolve();
 return {
  get target(){return target;},
  isCurrent:id=>id===version,
  select(value){
   const id=++version;target=value;
   const promise=pending.catch(()=>{}).then(()=>id===version?save(value):null);
   pending=promise;return {id,promise};
  },
  finish(id){if(id===version)target=null;},
  discard(){version++;target=null;pending=Promise.resolve();},
  async wait(){let awaited;do{awaited=pending;try{await awaited;}catch(error){if(awaited===pending)throw error;}}while(awaited!==pending);}
 };
}
