import {test,expect,Page} from '@playwright/test';
import {openEditor,waitForEditorReady} from './editor-helpers';
async function normalFrame(page:Page) {
 await expect(page.locator('#normal-piskel-editor')).toBeVisible();
 const root=(await(await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!;
 await expect(root.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();
 await expect(root.locator('#loading-mask')).toBeHidden();return root;
}
async function rootFor(page:Page,mode='custom') {
 await openEditor(page);
 if(mode==='custom')return page;
 await page.getByRole('tab',{name:'Student version',exact:true}).click();
 return normalFrame(page);
}
async function setup(page:Page,both=false,allowWrites=false) {
 await page.addInitScript(({both,allowWrites})=>{
  const originalSet=Storage.prototype.setItem;
  if(!localStorage.getItem('pref-test-seeded')){
   originalSet.call(localStorage,'PEN_SIZE','2');originalSet.call(localStorage,'NORMAL_PISKEL_PEN_SIZE','3');
   originalSet.call(localStorage,'piskel.existing-artwork','unchanged-artwork');
   originalSet.call(localStorage,'piskel.palettes','[]');
   originalSet.call(localStorage,'pref-test-seeded','yes');
  }
  (window as any).allowPreferenceWrites=allowWrites;
  Storage.prototype.setItem=function(key,value){
   if(this===localStorage && !(window as any).allowPreferenceWrites && (/^[A-Z_]+$/.test(key)||key==='student-pixel.workspace.v1'||/studio/i.test(key)||key==='asset-library-window'||key==='piskel.palettes'&&(window as any).blockPaletteWrites))throw new DOMException('Full','QuotaExceededError');
   return originalSet.call(this,key,value);
  };
  if(both){const open=indexedDB.open.bind(indexedDB);indexedDB.open=function(name,version){if(name==='PiskelPreferenceFallback')throw new DOMException('Blocked','SecurityError');return version===undefined?open(name):open(name,version);};}
 },{both,allowWrites});
}
async function stored(root:any,key:string) {
 return root.evaluate(key=>new Promise(resolve=>{const db=window.pskl.utils.PreferenceStorage.db_;if(!db)return resolve(null);const tx=db.transaction('values');const get=tx.objectStore('values').get(key);tx.oncomplete=()=>resolve(get.result?.value);}),key);
}
for(const mode of ['custom','normal'])test(`${mode}: full preference storage restores the newest save without replacing existing data`,async({page})=>{
 await setup(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));let root:any=await rootFor(page,mode);const key=mode==='normal'?'NORMAL_PISKEL_PEN_SIZE':'PEN_SIZE';
 expect(await root.evaluate(()=>window.pskl.UserSettings.get('PEN_SIZE'))).toBe(mode==='normal'?3:2);
 await root.locator('.pen-size-option[data-size="4"]').click();
 await expect.poll(()=>stored(root,key)).toBe('4');
 await expect(root.locator('#user-message')).toContainText('saved in the browser database');
 expect(await root.evaluate(()=>localStorage.getItem('PEN_SIZE'))).toBe('2');
 expect(await root.evaluate(()=>localStorage.getItem('NORMAL_PISKEL_PEN_SIZE'))).toBe('3');
 expect(await root.evaluate(()=>localStorage.getItem('piskel.existing-artwork'))).toBe('unchanged-artwork');
 await page.reload();if(mode==='normal')root=await normalFrame(page);else await waitForEditorReady(page);
 await expect.poll(()=>root.evaluate(()=>window.pskl?.UserSettings.get('PEN_SIZE'))).toBe(4);
 await expect(root.locator('.pen-size-option[data-size="4"]')).toHaveClass(/selected/);
 expect(await root.evaluate(()=>localStorage.getItem('piskel.palettes'))).toBe('[]');expect(errors).toEqual([]);
});
test('panel position, collapse and size survive quota failure and reload',async({page})=>{
 await setup(page);await openEditor(page);
 const size=page.getByRole('separator',{name:'Resize layers height',exact:true});await size.focus();await size.press('ArrowUp');
 const sizes=await page.evaluate(()=>window.pskl.UserSettings.get('WORKSPACE_LAYOUT'));
 await page.getByRole('button',{name:'Collapse Frames panel',exact:true}).click();
 await page.getByRole('button',{name:'Move Palettes panel',exact:true}).click();await page.getByRole('button',{name:'Dock left',exact:true}).click();
 const layout=await page.evaluate(()=>window.pskl.app.workspaceController.state);
 await expect.poll(()=>stored(page,'student-pixel.workspace.v1')).toBe(JSON.stringify(layout));
 await expect.poll(()=>stored(page,'WORKSPACE_LAYOUT')).toBe(JSON.stringify(sizes));
 await expect(page.locator('.workspace-sr-only[role="status"]')).toContainText('Layout saved in browser database');
 await page.reload();await expect(page.getByRole('button',{name:'Expand Frames panel',exact:true})).toBeVisible();
 await expect(page.locator('[data-dock="left"] [data-workspace-panel="palettes"]')).toBeVisible();
 expect(await page.evaluate(()=>window.pskl.UserSettings.get('WORKSPACE_LAYOUT'))).toEqual(sizes);
 expect(await page.evaluate(()=>window.pskl.app.workspaceController.state)).toEqual(layout);
 expect(await page.evaluate(()=>localStorage.getItem('piskel.existing-artwork'))).toBe('unchanged-artwork');
});
test('new valid local settings supersede stale fallback and rapid saves keep the last value',async({page})=>{
 await setup(page);await openEditor(page);
 await page.evaluate(async()=>{const s=window.pskl.utils.PreferenceStorage;await s.write('PEN_SIZE',4);(window as any).allowPreferenceWrites=true;await s.write('PEN_SIZE',2);});
 await page.reload();await expect(page.locator('.pen-size-option[data-size="2"]')).toHaveClass(/selected/);
 await page.evaluate(async()=>{const s=window.pskl.utils.PreferenceStorage;await Promise.all([s.write('PEN_SIZE',1),s.write('PEN_SIZE',3),s.write('PEN_SIZE',4)]);});
 await page.reload();await expect(page.locator('.pen-size-option[data-size="4"]')).toHaveClass(/selected/);
 await page.evaluate(()=>{(window as any).allowPreferenceWrites=true;localStorage.setItem('PEN_SIZE','3');});
 await page.reload();await expect(page.locator('.pen-size-option[data-size="3"]')).toHaveClass(/selected/);
});
test('healthy local storage remains usable when the fallback database is blocked',async({page})=>{
 await setup(page,true,true);await openEditor(page);
 await page.locator('.pen-size-option[data-size="4"]').click();await expect.poll(()=>page.evaluate(()=>localStorage.getItem('PEN_SIZE'))).toBe('4');
 await page.reload();await expect(page.locator('.pen-size-option[data-size="4"]')).toHaveClass(/selected/);
 await expect(page.locator('#user-message')).toHaveCount(0);
});
test('both storage failures keep editing available and truthfully report session-only settings',async({page})=>{
 await setup(page,true);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await openEditor(page);
 await page.locator('.pen-size-option[data-size="4"]').click();await expect(page.locator('#user-message')).toContainText('both browser storage methods are unavailable');
 await page.getByRole('button',{name:'Collapse Frames panel',exact:true}).click();await expect(page.locator('.workspace-sr-only[role="status"]')).toContainText('layout lasts for this visit');
 expect(await page.evaluate(()=>window.pskl.UserSettings.get('PEN_SIZE'))).toBe(4);
 expect(await page.evaluate(()=>localStorage.getItem('piskel.existing-artwork'))).toBe('unchanged-artwork');expect(errors).toEqual([]);
});
test('a damaged legacy preference recovers its database copy without overwriting the damaged data',async({page})=>{
 await setup(page);await openEditor(page);await page.evaluate(async()=>{await window.pskl.utils.PreferenceStorage.write('PEN_SIZE',4);(window as any).allowPreferenceWrites=true;localStorage.setItem('PEN_SIZE','{damaged');});
 await page.reload();await expect(page.locator('.pen-size-option[data-size="4"]')).toHaveClass(/selected/);
 expect(await page.evaluate(()=>localStorage.getItem('PEN_SIZE'))).toBe('{damaged');
});
test('an existing database preference survives blocked local reads and writes',async({page})=>{
 await setup(page);await openEditor(page);await page.evaluate(()=>window.pskl.utils.PreferenceStorage.write('PEN_SIZE',4));
 await page.addInitScript(()=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(key){if(key==='PEN_SIZE')throw new DOMException('Blocked','SecurityError');return get.call(this,key);};});
 await page.reload();await expect(page.locator('.pen-size-option[data-size="4"]')).toHaveClass(/selected/);
});

test('editor choice survives full storage without changing the legacy text format',async({page})=>{
 await setup(page);await openEditor(page);
 await page.getByRole('tab',{name:'Student version',exact:true}).click();
 await expect.poll(()=>stored(page,'STUDENT_PIXEL_EDITOR_MODE')).toBe('normal');
 expect(await page.evaluate(()=>localStorage.getItem('STUDENT_PIXEL_EDITOR_MODE'))).toBe('custom');
 await page.goto('./');await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');
});
test('Particle Studio window and detached panel restore after quota failure and reload',async({page})=>{
 await setup(page);await openEditor(page);await page.getByRole('button',{name:'Particle Studio',exact:true}).click();
 const heading=(await page.locator('.particle-heading').boundingBox())!;
 await page.mouse.move(heading.x+140,heading.y+15);await page.mouse.down();await page.mouse.move(heading.x+175,heading.y+40);await page.mouse.up();
 const before=(await page.locator('#dialog-container').boundingBox())!;
 await expect.poll(()=>stored(page,'piskel.particleStudioWindow')).not.toBeUndefined();
 const handle=(await page.getByRole('button',{name:'Move studio Options panel',exact:true}).boundingBox())!;
 await page.mouse.move(handle.x+25,handle.y+10);await page.mouse.down();await page.mouse.move(handle.x+5,handle.y+35);await page.mouse.up();
 await expect.poll(()=>stored(page,'studio-panels-ParticleStudioDialogController')).not.toBeUndefined();
 await page.reload();await expect(page.locator('.workspace-enabled')).toBeVisible();await page.getByRole('button',{name:'Particle Studio',exact:true}).click();
 const after=(await page.locator('#dialog-container').boundingBox())!;expect(after.x).toBeCloseTo(before.x,1);expect(after.y).toBeCloseTo(before.y,1);
 await expect(page.locator('.particle-properties')).toHaveAttribute('data-studio-floating','true');
});
test('Asset Library window restores its position without touching saved artwork',async({page})=>{
 await setup(page);await openEditor(page);await page.getByRole('button',{name:'Asset Library',exact:true}).click();
 const drag=(await page.locator('.asset-drag').boundingBox())!;await page.mouse.move(drag.x+30,drag.y+12);await page.mouse.down();await page.mouse.move(drag.x+10,drag.y+32);await page.mouse.up();
 const before=(await page.locator('#asset-library').boundingBox())!;await expect.poll(()=>stored(page,'asset-library-window')).not.toBeUndefined();
 await page.reload();await expect(page.locator('.workspace-enabled')).toBeVisible();await page.getByRole('button',{name:'Asset Library',exact:true}).click();
 const after=(await page.locator('#asset-library').boundingBox())!;expect(after.x).toBeCloseTo(before.x,1);expect(after.y).toBeCloseTo(before.y,1);
 expect(await page.evaluate(()=>localStorage.getItem('piskel.existing-artwork'))).toBe('unchanged-artwork');
});

for(const mode of ['custom','normal'])test(`${mode}: palette recovery preserves a newer selected-palette preference`,async({page})=>{
 await setup(page);let root:any=await rootFor(page,mode);
 await root.evaluate(()=>{(window as any).blockPaletteWrites=true;});
 await root.locator('.create-palette-button').click();await root.locator('[name="palette-name"]').fill('Preserved palette');await root.locator('[name="palette-name"]').dispatchEvent('input');
 await root.locator('.create-palette-actions [data-action="submit"]').click();
 await expect.poll(()=>root.evaluate(()=>window.pskl.app.paletteService.getPalettes().some((p:any)=>p.name==='Preserved palette'))).toBe(true);
 await expect.poll(()=>root.evaluate(()=>new Promise<boolean>((resolve,reject)=>{
  const request=indexedDB.open('PiskelPaletteFallback',1);
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result;const tx=db.transaction('palettes');const get=tx.objectStore('palettes').get('library');
   tx.oncomplete=()=>{db.close();resolve(!!get.result?.palettes.some((p:any)=>p.name==='Preserved palette'));};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }))).toBe(true);
 await root.locator('.palettes-list-select').selectOption('__current-colors');
 const key=(mode==='normal'?'NORMAL_PISKEL_':'')+'SELECTED_PALETTE';
 await expect.poll(()=>stored(root,key)).toBe(JSON.stringify('__current-colors'));
 await page.reload();if(mode==='normal')root=await normalFrame(page);else await waitForEditorReady(page);
 await expect.poll(()=>root.evaluate(()=>window.pskl?.app.paletteService.getPalettes().some((p:any)=>p.name==='Preserved palette'))).toBe(true);
 await expect(root.locator('.palettes-list-select')).toHaveValue('__current-colors');
 expect(await root.evaluate(()=>localStorage.getItem('piskel.palettes'))).toBe('[]');
});
