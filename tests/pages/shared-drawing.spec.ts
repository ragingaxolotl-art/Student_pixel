import {test,expect,type Page,type Frame} from '@playwright/test';
import fs from 'node:fs/promises';
import {openEditor,undo} from './editor-helpers';
async function switchTo(page:Page,mode:string):Promise<Page|Frame>{
 await page.getByRole('tab',{name:mode==='normal'?'Student version':'Testing version',exact:true}).click();
 await expect(page.getByRole('tab',{name:mode==='normal'?'Student version':'Testing version',exact:true})).toHaveAttribute('aria-selected','true');
 return mode==='normal'?(await(await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!:page;
}
async function packet(root:Page|Frame){return root.evaluate(()=>window.pskl.utils.SharedProjectState.capture());}
async function seed(page:Page){
 await page.evaluate(()=>{
  const s=window.pskl,c=s.app.piskelController;
  const p=new s.model.Piskel(24,20,7,new s.model.piskel.Descriptor('Layered character','100% editable'));
  for(let i=0;i<3;i++){
   const l=new s.model.Layer(['Background','Arm','Body group'][i]);
   l.rowState={groupNodeId:['base','arm','body'][i]};
   if(i===1)l.rowState.parentGroup='body';
   if(i===2){l.rowState.isGroup=true;l.setOpacity(.65);}
   for(let j=0;j<2;j++){const f=new s.model.Frame(24,20);if(i!==2){f.setPixel(2,3,i===0?'#ff8040':'rgba(12,67,156,0.5)');f.setPixel(9,8,i===0?'#ffffff':'#0080ff');}l.addFrame(f);}
   if(i===1)l.rowState.effects=[{id:'multiply',operation:'multiply',enabled:true,frame:null,params:{amount:100}}];
   p.addLayer(l);
  }
  p.hiddenFrames=[0];p.toolState={rigStudio:{bones:[{id:'knee',layerId:'arm',x:4,y:5}],poses:[{locks:{knee:{x:4,y:5}}}],paths:[{joint:'knee',points:[[4,5],[6,3]]}]},particleStudio:{seed:7},tileStudio:{tiles:[{id:'stone'}],map:[1]},assetLibrary:{revisions:{'tree@1':{name:'Tree'}}}};
  c.setPiskel(p);c.setCurrentLayerIndex(1);c.setCurrentFrameIndex(1);
 });
 await page.waitForTimeout(250);
}
async function image(root:Page|Frame){return root.evaluate(()=>{const c=window.pskl.app.piskelController,canvas=c.renderFrameAt(c.getCurrentFrameIndex(),true);return Array.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data);});}
test('groups, blend effects, alpha, all studio data, selected cel and speed survive both views and normal file save/import',async({page})=>{
 await openEditor(page);await seed(page);const before=await packet(page),render=await image(page);
 const normal=await switchTo(page,'normal');expect((await packet(normal)).project).toEqual(before.project);expect((await packet(normal)).layer).toBe(1);expect((await packet(normal)).frame).toBe(1);expect(await image(normal)).toEqual(render);
 await normal.locator('[data-setting="save"]').click();const waiting=page.waitForEvent('download');await normal.locator('[data-test-id="save-file-download-button"]').click({modifiers:['Shift']});await normal.locator('.download-name-dialog [name=version]').fill('5');await normal.locator('.download-name-dialog [type=submit]').click();
 const file=await waiting;expect(file.suggestedFilename()).toBe('Layered character-v5.piskel');const data=JSON.parse(await fs.readFile((await file.path())!,'utf8'));expect(data.piskel.toolState).toEqual(before.project.toolState);expect(JSON.parse(data.piskel.layers[1]).rowState).toEqual(before.project.layers[1].rowState);
 await normal.evaluate(async data=>{const s=window.pskl,p=await new Promise<any>((resolve,reject)=>s.utils.serialization.Deserializer.deserialize(data,resolve,reject));s.app.piskelController.setPiskel(p);s.app.piskelController.setCurrentLayerIndex(1);s.app.piskelController.setCurrentFrameIndex(1);},data);
 expect((await packet(normal)).project).toEqual(before.project);await switchTo(page,'custom');expect((await packet(page)).project).toEqual(before.project);expect(await image(page)).toEqual(render);
});
test('actual normal painting and Undo carry back while unchanged switching retains the existing history',async({page})=>{
 await openEditor(page);await seed(page);const before=await packet(page);const normal=await switchTo(page,'normal');
 await normal.locator('[data-tool-id="tool-pen"]').click();await normal.waitForTimeout(250);
 const point=await normal.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(12,10));await page.mouse.click(point.x+(await page.locator('#normal-piskel-editor').boundingBox())!.x,point.y+(await page.locator('#normal-piskel-editor').boundingBox())!.y);
 const painted=await packet(normal);expect(painted.project.layers[1].frames[1]).not.toEqual(before.project.layers[1].frames[1]);
 await switchTo(page,'custom');expect((await packet(page)).project).toEqual(painted.project);const count=await page.evaluate(()=>window.pskl.app.historyService.stateQueue.length);
 await switchTo(page,'normal');await switchTo(page,'custom');expect(await page.evaluate(()=>window.pskl.app.historyService.stateQueue.length)).toBe(count);
 await page.waitForFunction(()=>window.pskl.app.historyService.isLoadStateAllowed_(window.pskl.app.historyService.currentIndex-1));await undo(page);await expect.poll(async()=> (await packet(page)).project.layers[1].frames[1]).toEqual(before.project.layers[1].frames[1]);
 await switchTo(page,'normal');expect((await packet(normal)).project.layers[1].frames[1]).toEqual(before.project.layers[1].frames[1]);
});
test('switching keeps the suggested version and can begin by opening a drawing in Student version',async({page})=>{
 await openEditor(page);const normal=await switchTo(page,'normal');await normal.evaluate(()=>{const s=window.pskl,c=s.app.piskelController;c.getPiskel().setName('Normal start');c.getCurrentFrame().setPixel(3,3,'#00ff00');s.utils.DownloadNaming.rememberVersion(c.getPiskel(),'8');});
 await switchTo(page,'custom');expect((await packet(page)).project.descriptor.name).toBe('Normal start');expect((await packet(page)).version).toBe('8');
 await page.locator('[data-setting="save"]').click();
 const saved=page.waitForEvent('download');
 await page.locator('[data-test-id="save-file-download-button"]').click();
 await expect(page.locator('.download-name-dialog')).toHaveCount(0);
 expect((await saved).suggestedFilename()).toBe('Normal start-v8.piskel');
});
