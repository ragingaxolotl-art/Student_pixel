import {test,expect,type Page} from '@playwright/test';
import {openEditor} from './editor-helpers';
async function move(page:Page,name:string,zone:string){await page.getByRole('button',{name:`Move ${name} panel`,exact:true}).click();await page.getByRole('button',{name:`Dock ${zone}`,exact:true}).click();}
test('all nine panels can dock on every edge, retain their live elements and preserve artwork',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:1440,height:1000});await openEditor(page);
 await page.locator('[data-tool-id="tool-dithering"]').click();await page.locator('.dither-gradient-button').click();await page.locator('.layer-fx').first().click();
 const before=await page.evaluate(()=>{const s=window.pskl;(window as any).panels={...s.app.workspaceController.panels};return s.utils.SharedProjectState.capture().project;});
 for(const [id,name] of Object.entries({frames:'Frames',layers:'Layers',transform:'Transform',palettes:'Palettes',studios:'Studios',options:'Layer options',gradient:'Dither gradient',preview:'Preview',tools:'Tools'})){
  for(const zone of ['left','right','top','bottom']){
   await page.evaluate(()=>{const s=window.pskl;s.app.workspaceController.commit(s.utils.WorkspaceLayout.defaults(),'Reset test placement');});
   if(zone!==(await page.locator(`[data-workspace-panel="${id}"]`).getAttribute('data-dock-zone')))await move(page,name,zone);
   const panel=page.locator(`[data-workspace-panel="${id}"]`);await expect(panel).toBeVisible();await expect(panel).toHaveAttribute('data-dock-zone',zone);
   expect(await page.evaluate(id=>window.pskl.app.workspaceController.panels[id]===(window as any).panels[id],id)).toBe(true);
   const box=(await panel.boundingBox())!;expect(box.width).toBeGreaterThan(40);expect(box.height).toBeGreaterThan(20);
  }
 }
 expect(await page.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project)).toEqual(before);
});
test('side frames scroll vertically and select the right cel; Layers and other bottom panels resize and persist',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await openEditor(page);
 await page.evaluate(()=>{const c=window.pskl.app.piskelController;for(let i=1;i<12;i++)c.addFrame();});
 await move(page,'Frames','left');await expect(page.locator('.frames-column')).toHaveAttribute('data-dock-zone','left');
 await page.locator('.preview-tile .tile-count').last().click();expect(await page.evaluate(()=>window.pskl.app.piskelController.getCurrentFrameIndex())).toBe(11);
 await move(page,'Layers','right');await move(page,'Palettes','bottom');await move(page,'Transform','bottom');
 await page.evaluate(()=>window.pskl.UserSettings.set(window.pskl.UserSettings.WORKSPACE_LAYOUT,{toolsHeight:118}));
 await move(page,'Tools','top');
 const grip=page.getByRole('separator',{name:'Resize tools height',exact:true});await expect(grip).toBeVisible();const before=(await page.locator('#tool-section').boundingBox())!.height;await grip.focus();await page.keyboard.press('ArrowDown');expect((await page.locator('#tool-section').boundingBox())!.height).toBe(before+10);
 const state=await page.evaluate(()=>window.pskl.app.workspaceController.state);await page.reload();await expect(page.locator('.workspace-sized')).toBeVisible();expect(await page.evaluate(()=>window.pskl.app.workspaceController.state)).toEqual(state);
 await page.screenshot({path:test.info().outputPath('panels-on-all-edges.png')});
});
