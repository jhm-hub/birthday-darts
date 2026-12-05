import {build} from 'esbuild';
import {cp,mkdir,rm,readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});await cp('public','dist',{recursive:true,mode:constants.COPYFILE_FICLONE});
const entries=['player','library','motion-preview','celebration-preview','gift-editor','gift-player','gift-concepts','gift-variety-app','gift-choices-app','gift-hunt-app','vault-editor','vault-player','vault-art-preview','vault-concepts','vault-scenes','vault-tokens','vault-audio-worker','vault-token-audio-worker','pinata-editor','pinata-player','pinata-art-preview','brokie-app','double-app','bonus-app','mirror-app','wheel-demo-app','wheel-lab-app','roulette-app','wheel-guide-app','home','shared-settings-ui','shared-versions','desk'];
await build({entryPoints:entries.map(name=>'src/'+name+'.js'),outdir:'dist',bundle:true,format:'esm',target:['chrome100','firefox102','safari16'],minify:true,legalComments:'linked'});
// The desk keeps game HTML in iframes. Include their code and markup in its
// revision so a player-only update cannot keep serving an older cached frame.
const deskRevision=createHash('sha256');
for(const name of entries.filter(name=>name!=='desk'))deskRevision.update(await readFile('dist/'+name+'.js'));
for(const file of (await readdir('public')).filter(file=>!file.startsWith('.')&&/\.(html|css)$/.test(file)).sort())deskRevision.update(file).update(await readFile('public/'+file));
await build({entryPoints:['src/desk.js'],outdir:'dist',bundle:true,format:'esm',target:['chrome100','firefox102','safari16'],minify:true,legalComments:'linked',define:{__FAITH_DESK_BUILD__:JSON.stringify(deskRevision.digest('hex').slice(0,12))}});
// Pages can cache unchanged script URLs across a refresh. Tie each entry URL
// to its actual bundle so the editor, OBS display and previews load together.
for(const worker of ['vault-audio-worker','vault-token-audio-worker']){
 const version=createHash('sha256').update(await readFile('dist/'+worker+'.js')).digest('hex').slice(0,12);
 for(const name of entries){const path='dist/'+name+'.js',js=await readFile(path,'utf8');await writeFile(path,js.replaceAll('./'+worker+'.js','./'+worker+'.js?v='+version));}
}
const versions=new Map();
for(const name of entries)versions.set(name,createHash('sha256').update(await readFile('dist/'+name+'.js')).digest('hex').slice(0,12));
const styles=new Map();
for(const file of await readdir('dist'))if(file.endsWith('.css'))styles.set(file,createHash('sha256').update(await readFile('dist/'+file)).digest('hex').slice(0,12));
for(const file of await readdir('dist'))if(file.endsWith('.html')){
 const path='dist/'+file,html=await readFile(path,'utf8');
 await writeFile(path,html.replace(/src="\.\/(player|library|motion-preview|celebration-preview|gift-editor|gift-player|gift-concepts|gift-variety-app|gift-choices-app|gift-hunt-app|vault-editor|vault-player|vault-art-preview|vault-concepts|vault-scenes|vault-tokens|pinata-editor|pinata-player|pinata-art-preview|brokie-app|double-app|bonus-app|mirror-app|wheel-demo-app|wheel-lab-app|roulette-app|wheel-guide-app|home|shared-settings-ui|shared-versions|desk)\.js"/g,(_,name)=>'src="./'+name+'.js?v='+versions.get(name)+'"')
  .replace(/href="\.\/([\w-]+\.css)(?:\?[^"\s]*)?"/g,(full,file)=>styles.has(file)?'href="./'+file+'?v='+styles.get(file)+'"':full));
}
// The editor's iframe is an HTML document with its own cache entry. Version it
// after rewriting its scripts/styles so a fresh editor cannot embed old code.
const previewVersion=createHash('sha256').update(await readFile('dist/preview.html')).digest('hex').slice(0,12);
await writeFile('dist/darts.html',(await readFile('dist/darts.html','utf8')).replace('src="./preview.html"','src="./preview.html?v='+previewVersion+'"'));
console.log('Built browser game in dist/');
