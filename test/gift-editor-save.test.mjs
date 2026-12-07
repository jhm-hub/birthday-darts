import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DEFAULT_GIFTS,validateGiftWidget} from '../src/gift-game.js';

// Exercise the editor's actual handlers with only its surrounding DOM/rendering
// replaced. Network completion is controlled independently of form edits.
const source=await readFile(new URL('../src/gift-editor.js',import.meta.url),'utf8');
const handlers=source.slice(source.indexOf('function changed()'),source.indexOf('function list()'));
const readDraft=source.slice(source.indexOf('function readDraft()'),source.indexOf('function row('));
function fixture(){
 const records=new Map([[DEFAULT_GIFTS.id,structuredClone(DEFAULT_GIFTS)]]),pending=[],events=[],elements=new Map();let lastMessage='',ranges,address='';
 function $(key){if(!elements.has(key))elements.set(key,{value:'',textContent:'',disabled:false,children:[],replaceChildren(){this.children=[];},querySelectorAll(){return [];}});return elements.get(key);}
 const store={list:()=>[...records.values()].map(value=>structuredClone(value)),save(input){const value=validateGiftWidget(input);let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});pending.push({value,accept(){records.set(value.id,value);resolve(value);},reject});return promise;}};
 const bootstrap=`let widgets=[],selected=null,dirty=false,draftValue=null,draftVersion=0,draftContext=0,draftId=null,refreshTimer;
 function refresh(){draftValue=readDraft();}function list(){}function links(){}
 ${readDraft}\n${handlers}
 return {edit,changed,save:saveDraft,read:readDraft,state:()=>({selected,dirty,draftVersion,draftContext,draftId,widgets})};`;
 const editor=new Function('$','giftStore','validateGiftWidget','rangeFields','window','location','history','message','row','setTimeout','clearTimeout',bootstrap)(
  $,store,validateGiftWidget,{set:v=>{ranges=structuredClone(v);},read:()=>structuredClone(ranges)},
  {dispatchEvent:e=>events.push(e.type)},{href:'https://example.test/gifts.html'},{replaceState:(_,__,url)=>{address=String(url);}},text=>{lastMessage=text;},
  value=>$('#prize-rows').children.push({querySelector:selector=>({value:selector==='select'?value.kind:selector==='.prize-value'?value.value:value.weight})}),()=>1,()=>{}
 );
 editor.edit(structuredClone(DEFAULT_GIFTS));
 return {editor,pending,events,records,$,message:()=>lastMessage,address:()=>address,change(name){$('#game-name').value=name;editor.changed();}};
}

test('a completed save keeps newer form edits dirty and a second save updates the same game',async()=>{
 const f=fixture();f.change('Sent draft');const saving=f.editor.save();f.change('Latest draft');const clean=f.events.filter(e=>e==='shared-settings-clean').length;f.pending[0].accept();await saving;
 assert.equal(f.$('#game-name').value,'Latest draft');assert.equal(f.editor.state().dirty,true);assert.match(f.message(),/latest edits are not saved/);assert.equal(f.events.filter(e=>e==='shared-settings-clean').length,clean);
 const next=f.editor.save();assert.equal(f.pending[1].value.id,DEFAULT_GIFTS.id);f.pending[1].accept();await next;assert.equal(f.records.size,1);assert.equal(f.records.get(DEFAULT_GIFTS.id).name,'Latest draft');assert.equal(f.editor.state().dirty,false);
});

test('a new draft keeps one ID across previews, pending submissions and accepted ID adoption',async()=>{
 const f=fixture();f.editor.edit({...structuredClone(DEFAULT_GIFTS),id:undefined,name:'New game'});const id=f.editor.read().id;assert.equal(f.editor.read().id,id);
 const first=f.editor.save();f.change('Newer new game');const second=f.editor.save();assert.equal(f.pending[0].value.id,id);assert.equal(f.pending[1].value.id,id);
 f.pending[0].accept();await first;assert.equal(f.editor.state().selected,id);assert.equal(f.$('#game-name').value,'Newer new game');assert.equal(f.editor.state().dirty,true);assert.equal(new URL(f.address()).searchParams.get('id'),id);
 f.pending[1].accept();await second;assert.equal(f.records.size,2);assert.equal(f.records.get(id).name,'Newer new game');assert.equal(f.editor.state().dirty,false);
});

test('switching forms while saving cannot switch back or overwrite the newly opened draft',async()=>{
 const f=fixture();f.change('Saving former game');const saving=f.editor.save();f.editor.edit({...structuredClone(DEFAULT_GIFTS),id:undefined,name:'Separate draft'});const id=f.editor.read().id;f.pending[0].accept();await saving;
 assert.equal(f.editor.state().selected,null);assert.equal(f.editor.read().id,id);assert.equal(f.$('#game-name').value,'Separate draft');assert.equal(f.message(),'');
});

test('duplicate completion adds its saved copy while leaving newer original edits untouched',async()=>{
 const f=fixture(),copy=f.editor.save(true);f.change('New original edits');f.pending[0].accept();await copy;
 assert.equal(f.editor.state().selected,DEFAULT_GIFTS.id);assert.equal(f.$('#game-name').value,'New original edits');assert.equal(f.editor.state().dirty,true);assert.equal(f.records.size,2);assert.match(f.message(),/Created a separate.*latest edits are not saved/);
});

test('save failure preserves the latest dirty fields and cannot report them saved',async()=>{
 const f=fixture();f.change('Sent draft');const saving=f.editor.save();f.change('Latest unsaved');f.pending[0].reject(Error('Network unavailable'));await saving;
 assert.equal(f.$('#game-name').value,'Latest unsaved');assert.equal(f.editor.state().dirty,true);assert.equal(f.records.get(DEFAULT_GIFTS.id).name,DEFAULT_GIFTS.name);assert.match(f.message(),/Network unavailable/);
});
