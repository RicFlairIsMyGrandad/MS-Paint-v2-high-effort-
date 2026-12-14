import { _electron as electron } from '@playwright/test';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

const windows = process.platform === 'win32';
const executablePath = resolve(process.env.PAINTPLUS_TEST_EXECUTABLE ||
  (windows ? 'release/win-unpacked/PaintPlus.exe' : 'release/linux-unpacked/paintplus'));
const root = await mkdtemp(join(tmpdir(), 'PaintPlus open Ω '));
const profile = join(root, 'profile'), assets = join(root, 'assets');
await mkdir(profile);
await mkdir(assets);
await writeFile(join(profile, 'settings.json'), JSON.stringify({outputFolder:root}));
const project = join(root,'Layered drawing.paintplus'), png = join(root,'Blue sample.png');
async function launch(file, check) {
  const app = await electron.launch({
    executablePath, args: [...(windows ? [] : ['--no-sandbox']), '--user-data-dir='+profile, ...(file ? [file] : [])],
    env: {...process.env,...(!windows ? {DISPLAY:':99', XDG_CACHE_HOME:'/workspace/.cache'} : {})}
  });
  const page = await app.firstWindow();
  try {
    await page.waitForFunction(()=>window.paintplus);
    if(file)await page.waitForFunction(path=>paintplus.currentFile===path,file);
    await check(page,app);
  } finally {
    await app.evaluate(({app})=>app.exit(0)).catch(()=>{});
    await app.close().catch(()=>{});
  }
}
async function verifyProject(page){
  assert.deepEqual(await page.evaluate(()=>{
    const d=paintplus.doc;
    return [d.width,d.height,d.layers.map(l=>l.groupName),d.objects.map(o=>o.name),
      ...[1,8].map(x=>Array.from(document.querySelector('#display').getContext('2d').getImageData(x,1,1,1).data))];
  }),[45,31,['Named group','Named group'],['Blue object'],[255,0,0,255],[0,0,255,255]]);
}
await launch(null,async(page,app)=>{
  await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({filePaths:[folder],canceled:false});},assets);
  await page.evaluate(async()=>{
    await desktop.chooseFolder('assets');
    const d=paintplus.doc;
    d.resizeCanvas(45,31);
    const ctx=d.activeLayer.canvas.getContext('2d');
    ctx.fillStyle='red';ctx.fillRect(0,0,4,4);
    const c=document.createElement('canvas');c.width=c.height=9;
    c.getContext('2d').fillStyle='blue';c.getContext('2d').fillRect(0,0,9,9);
    d.insert(c,'Blue object',true,{x:6});
    d.groupLayers(d.layers.map(l=>l.id));
    d.layers.forEach(l=>l.groupName='Named group');
    const filename=document.querySelector('#filename'),format=document.querySelector('#export-format');
    filename.value='Layered drawing';format.value='paintplus';
    await paintplus.quickSave();
    filename.value='Blue sample';format.value='png';
    await paintplus.quickSave();
    await paintplus.quickSave();
    ctx.fillStyle='green';ctx.fillRect(0,0,9,9);
    d.invalidateLayers();
    await paintplus.quickSave(true);
    d.dirty=false;
  });
  assert.notDeepEqual(await readFile(png),await readFile(join(root,'Blue sample (2).png')));
  const settings=JSON.parse(await readFile(join(profile,'settings.json'),'utf8'));
  assert.equal(settings.outputFolder,root);
  assert.equal(settings.assetFolder,assets);
  await app.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({filePaths:[path],canceled:false});},project);
  await page.evaluate(async()=>{await paintplus.newDocument();paintplus.doc.dirty=false;await paintplus.open();});
  await page.waitForFunction(()=>document.querySelector('#display').width===45);
  await verifyProject(page);
});
await launch(project,async page=>{
  await page.waitForFunction(()=>document.querySelector('#display').width===45);
  await verifyProject(page);
});
const nearby=join(assets,'Session sample.png');
await writeFile(nearby,await readFile(png));
await launch(nearby,async page=>{
  await page.waitForFunction(()=>document.querySelector('#display').width===45);
  assert.equal(await page.inputValue('#filename'),'Session sample');
  await page.evaluate(()=>paintplus.quickSave());
  assert.deepEqual(await readFile(join(assets,'Session sample (2).png')),await readFile(png));
  assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelector('#display').getContext('2d').getImageData(1,1,1,1).data)),[0,128,0,255]);
});
await launch(null,async page=>{
  await page.fill('#filename','Back home');
  await page.evaluate(()=>paintplus.quickSave());
  assert((await readFile(join(root,'Back home.png'))).length>0);
  await page.evaluate(()=>{
    paintplus.prefs.dropName=false;
    paintplus.prefs.dropFolder=true;
    const input=document.createElement('input');
    input.type='file';input.id='native-drop';document.body.append(input);
  });
  await page.setInputFiles('#native-drop',nearby);
  await page.evaluate(()=>{
    const transfer=new DataTransfer();
    transfer.items.add(document.querySelector('#native-drop').files[0]);
    document.querySelector('#viewport').dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true}));
  });
  await page.waitForFunction(path=>paintplus.sessionFolder===path,assets);
  assert.equal(await page.inputValue('#filename'),'Back home');
  await page.evaluate(()=>paintplus.quickSave());
  assert((await readFile(join(assets,'Back home.png'))).length>0);
  assert.equal(JSON.parse(await readFile(join(profile,'settings.json'),'utf8')).outputFolder,root);
});
if(windows && process.env.GITHUB_ACTIONS && process.env.PAINTPLUS_TEST_EXECUTABLE){
  const command=execFileSync('reg.exe',['query','HKCU\\Software\\Classes\\PaintPlus.PNG\\shell\\open\\command','/ve'],{encoding:'utf8'});
  assert(command.includes(`"${executablePath}" "%1"`),'Incorrect PNG Open With command');
  const report='docs/windows-install-test-results.json';
  const results=JSON.parse((await readFile(report,'utf8')).replace(/^\uFEFF/,''));
  await writeFile(report,JSON.stringify({...results,sessionFolder:true,dropFolder:true,pngOpenWithCommand:true,projectDialog:true,projectLaunch:true,pngLaunch:true,independentFolders:true,replace:true},null,2));
}
console.log('PASS: independent folders, numbered Save, Replace, project dialog, project and PNG executable arguments, visible pixels');
