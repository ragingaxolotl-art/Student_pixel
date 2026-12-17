import {test,expect,Page} from '@playwright/test';
import fs from 'node:fs/promises';
import {openEditor} from './editor-helpers';
const helper=(p:Page)=>p.getByRole('region',{name:'Palette Helper',exact:true});
async function open(p:Page){await openEditor(p);await p.getByRole('button',{name:'Palette Helper',exact:true}).click();await expect(helper(p)).toBeVisible();return helper(p);}
const art=(p:Page)=>p.evaluate(()=>window.pskl.app.piskelController.getLayers().map((l:any)=>({name:l.getName(),frames:l.getFrames().map((f:any)=>Array.from(f.pixels))})));
async function waitStored(p:Page,key:string){await expect.poll(()=>p.evaluate(key=>new Promise(resolve=>{const db=window.pskl.utils.PreferenceStorage.db_;const tx=db.transaction('values');const get=tx.objectStore('values').get(key);tx.oncomplete=()=>resolve(!!get.result);}),key)).toBe(true);}

test('three decreasing-value rectangles open a nonmodal helper; choosing swatches paints without changing the source first',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await openEditor(page);const original=await art(page);
 const icon=page.getByRole('button',{name:'Palette Helper',exact:true});await expect(icon.locator('img')).toHaveAttribute('src','img/icons/palette-helper.svg');
 const svg=await(await page.request.get('./img/icons/palette-helper.svg')).text();expect(svg.match(/<rect /g)).toHaveLength(3);expect(svg).toContain('#ededed');expect(svg).toContain('#a0a0a0');expect(svg).toContain('#454545');
 await icon.click();const h=helper(page);await expect(h.locator('[data-ramp]')).toHaveCount(6);
 await h.getByLabel('Base color',{exact:true}).fill('#e04040');
 const swatch=h.locator('[data-ramp="shade"] .ph-strip button').nth(2),color=await swatch.getAttribute('data-color');await swatch.click();
 expect(await page.evaluate(()=>window.pskl.app.selectedColorsService.getPrimaryColor())).toBe(color);expect(await art(page)).toEqual(original);
 const pt=await page.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(3,3));await page.mouse.click(pt.x,pt.y);
 expect(await page.evaluate(()=>window.pskl.app.piskelController.getCurrentFrame().getPixel(3,3))).not.toBe(0);
 await swatch.click({button:'right'});expect(await page.evaluate(()=>window.pskl.app.selectedColorsService.getSecondaryColor())).toBe(color);
 await h.getByRole('button',{name:'Close Palette Helper',exact:true}).click();await expect(h).toBeHidden();await expect(icon).toBeFocused();
});
test('every interpolation and curve updates the visible ramps; endpoints, counts, alpha and hue routes work',async({page})=>{
 const h=await open(page),original=await art(page);await h.getByLabel('Shadow color',{exact:true}).fill('#ff0000');await h.getByLabel('Base color',{exact:true}).fill('#0000ff');await h.getByLabel('Highlight color',{exact:true}).fill('#00ff00');
 for(const space of ['oklab','rgb','linear','hsv','hsl']){await h.getByLabel('Interpolation',{exact:true}).selectOption(space);await h.getByLabel('Colors per ramp',{exact:true}).fill('5');await expect(h.locator('[data-ramp="shade"] .ph-strip button')).toHaveCount(5);await expect(h.locator('[data-ramp="shade"] .ph-strip button').first()).toHaveAttribute('data-color','#ff0000');await expect(h.locator('[data-ramp="shade"] .ph-strip button').nth(2)).toHaveAttribute('data-color','#0000ff');}
 await h.getByLabel('Hue route',{exact:true}).selectOption('short');const before=await h.locator('[data-ramp="shade"] .ph-strip button').nth(1).getAttribute('data-color');await h.getByLabel('Hue route',{exact:true}).selectOption('long');expect(await h.locator('[data-ramp="shade"] .ph-strip button').nth(1).getAttribute('data-color')).not.toBe(before);
 for(const curve of ['linear','smooth','sineIn','sineOut','sineBoth','quadIn','quadOut','quadBoth','cubicIn','cubicOut','cubicBoth'])await h.getByLabel('Curve',{exact:true}).selectOption(curve);
 await h.getByLabel('Colors per ramp',{exact:true}).fill('32');await h.getByLabel('Hue wheel colors',{exact:true}).fill('7');await expect(h.locator('[data-ramp="shade"] .ph-strip button')).toHaveCount(32);await expect(h.locator('[data-ramp="hue"] .ph-strip button')).toHaveCount(7);
 await h.getByLabel('Base opacity',{exact:true}).fill('50');await expect(h.locator('[data-ramp="shade"] .ph-strip button').nth(16)).toHaveAttribute('data-color','rgba(0, 0, 255, 0.5)');
 await h.getByLabel('Include shadow',{exact:true}).uncheck();await h.getByLabel('Include highlight',{exact:true}).uncheck();await expect(h.locator('[data-ramp="shade"] .ph-strip button')).toHaveCount(30);
 await h.getByText('Advanced shade controls',{exact:true}).click();await h.getByLabel('Saturation correction',{exact:true}).selectOption('hsv');await h.getByLabel('Light correction',{exact:true}).selectOption('hsl');await h.getByLabel('Saturation reach (%)',{exact:true}).fill('30');await h.getByLabel('Light curve',{exact:true}).selectOption('sineOut');expect(await art(page)).toEqual(original);
});
test('create and append palettes preserve existing duplicates, names and artwork',async({page})=>{
 const h=await open(page),before=await art(page);
 await h.getByLabel('Generated palette name',{exact:true}).fill('My shade ramp');await h.getByRole('button',{name:'Create palette from ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('Palette saved');
 const created=await page.evaluate(()=>window.pskl.app.paletteService.getPalettes().find((p:any)=>p.name==='My shade ramp'));expect(created.colors.length).toBeGreaterThan(1);
 await page.evaluate(async()=>{const s=window.pskl.app.paletteService;s.savePalette(new window.pskl.model.Palette('keep-duplicates','Keep duplicates',['#112233','#112233','rgba(18, 52, 86, 0.5)']));await s.lastSave_;});
 await h.getByLabel('Palette Helper destination',{exact:true}).selectOption('keep-duplicates');await h.getByLabel('Include Hue wheel in palette',{exact:true}).check();await h.getByRole('button',{name:'Append selected ramps',exact:true}).click();
 await expect(h.getByRole('status')).toContainText('Palette saved');const palette=await page.evaluate(()=>window.pskl.app.paletteService.getPaletteById('keep-duplicates'));expect(palette.colors.slice(0,3)).toEqual(['#112233','#112233','rgba(18, 52, 86, 0.5)']);expect(palette.name).toBe('Keep duplicates');expect(await art(page)).toEqual(before);
 await h.getByRole('button',{name:'Append selected ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('already in this palette');
});
test('palette size limits reject append without truncating stored colors or artwork',async({page})=>{
 const h=await open(page);const colors=await page.evaluate(async()=>{const colors=Array.from({length:256},(_,i)=>'#0000'+i.toString(16).padStart(2,'0'));const s=window.pskl.app.paletteService;s.savePalette(new window.pskl.model.Palette('full','Full',colors));await s.lastSave_;return colors;});
 await h.getByLabel('Palette Helper destination',{exact:true}).selectOption('full');await h.getByRole('button',{name:'Append selected ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('exceed 256');expect(await page.evaluate(()=>window.pskl.app.paletteService.getPaletteById('full').getColors())).toEqual(colors);
});
test('settings, named presets and generated palettes survive full storage and reload without removing data',async({page})=>{
 await page.addInitScript(()=>{const set=Storage.prototype.setItem;if(!localStorage.getItem('helper-art-sentinel'))set.call(localStorage,'helper-art-sentinel','keep this');Storage.prototype.setItem=function(key,value){if(this===localStorage)throw new DOMException('Full','QuotaExceededError');return set.call(this,key,value);};});
 let h=await open(page);await h.getByLabel('Base color',{exact:true}).fill('#b254a1');await h.getByLabel('Colors per ramp',{exact:true}).fill('7');await h.getByLabel('Curve',{exact:true}).selectOption('quadIn');await h.getByText('Presets',{exact:true}).click();await h.getByLabel('Include Hue wheel in palette',{exact:true}).check();await h.getByLabel('Preset name',{exact:true}).fill('My seven colors');await h.getByRole('button',{name:'Save preset',exact:true}).click();await expect(h.getByRole('status')).toContainText('Preset saved');
 await h.getByLabel('Generated palette name',{exact:true}).fill('Database ramp');await h.getByRole('button',{name:'Create palette from ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('Palette saved in browser database');await waitStored(page,'student-pixel.palette-helper.settings');
 await page.reload();await page.getByRole('button',{name:'Palette Helper',exact:true}).click();h=helper(page);await expect(h.getByLabel('Colors per ramp',{exact:true})).toHaveValue('7');await expect(h.getByLabel('Curve',{exact:true})).toHaveValue('quadIn');
 await h.getByText('Presets',{exact:true}).click();await h.getByLabel('Palette Helper preset',{exact:true}).selectOption({label:'My seven colors'});await expect(h.getByLabel('Base color',{exact:true})).toHaveValue('#b254a1');await expect(h.getByLabel('Include Hue wheel in palette',{exact:true})).toBeChecked();
 await expect.poll(()=>page.evaluate(()=>window.pskl.app.paletteService.getPalettes().some((p:any)=>p.name==='Database ramp'))).toBe(true);expect(await page.evaluate(()=>localStorage.getItem('helper-art-sentinel'))).toBe('keep this');
});
test('window can move, resize, collapse and cancel a drag; geometry survives reopening and reload',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});const h=await open(page);const before=(await h.boundingBox())!;
 await h.getByRole('button',{name:'Move Palette Helper',exact:true}).press('ArrowLeft');await h.getByRole('button',{name:'Resize Palette Helper',exact:true}).press('ArrowRight');const resized=(await h.boundingBox())!;expect(resized.x).toBe(before.x-10);expect(resized.width).toBe(before.width+10);
 const move=(await h.getByRole('button',{name:'Move Palette Helper',exact:true}).boundingBox())!;await page.mouse.move(move.x+30,move.y+12);await page.mouse.down();await page.mouse.move(move.x-70,move.y+65,{steps:5});await page.keyboard.press('Escape');await page.mouse.up();expect(await h.boundingBox()).toEqual(resized);
 await h.getByRole('button',{name:'Collapse Palette Helper',exact:true}).click();expect((await h.boundingBox())!.height).toBeLessThan(40);await h.getByRole('button',{name:'Expand Palette Helper',exact:true}).click();expect(await h.boundingBox()).toEqual(resized);
 await waitStored(page,'student-pixel.palette-helper.window');await page.reload();await page.getByRole('button',{name:'Palette Helper',exact:true}).click();expect(await helper(page).boundingBox()).toEqual(resized);
});
test('a narrow helper scrolls its contents and stays inside the viewport',async({page})=>{
 await page.setViewportSize({width:320,height:700});const h=await open(page);const box=(await h.boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(320);expect(box.y+box.height).toBeLessThanOrEqual(700);
 expect(await h.locator('.ph-body').evaluate(e=>e.scrollHeight>e.clientHeight)).toBe(true);await h.getByRole('button',{name:'Export PNG',exact:true}).scrollIntoViewIfNeeded();await expect(h.getByRole('button',{name:'Export PNG',exact:true})).toBeVisible();await h.getByRole('button',{name:'Close Palette Helper',exact:true}).click();await expect(h).toBeHidden();
});
test('exported swatches have the right PNG size and GPL colors; each editor has its own working helper',async({page})=>{
 const h=await open(page);await h.getByLabel('Colors per ramp',{exact:true}).fill('5');await h.getByLabel('Generated palette name',{exact:true}).fill('Five colors');const count=await page.evaluate(()=>window.pskl.app.paletteHelperController.selectedColors().length);
 await h.getByLabel('Base opacity',{exact:true}).fill('50');let pending=page.waitForEvent('download');await h.getByRole('button',{name:'Export PNG',exact:true}).click();const png=await pending;expect(png.suggestedFilename()).toBe('Five colors.png');const bytes=await fs.readFile((await png.path())!);expect(bytes.subarray(1,4).toString()).toBe('PNG');expect(bytes.readUInt32BE(16)).toBe(count*12);expect(bytes.readUInt32BE(20)).toBe(12);
 const alpha=await page.evaluate(async bytes=>{const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);return ctx.getImageData(Math.floor(image.width/2),6,1,1).data[3];},Array.from(bytes));expect(alpha).toBe(128);
 pending=page.waitForEvent('download');await h.getByRole('button',{name:'Export GPL',exact:true}).click();const gpl=await pending;expect((await fs.readFile((await gpl.path())!,'utf8')).startsWith('GIMP Palette')).toBe(true);
 await page.getByRole('tab',{name:'Student version',exact:true}).click();await expect(h).toBeHidden();const f=page.frameLocator('#normal-piskel-editor');await expect(f.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();await f.getByRole('button',{name:'Palette Helper',exact:true}).click();await expect(f.getByRole('region',{name:'Palette Helper',exact:true})).toBeVisible();
 await page.getByRole('tab',{name:'Testing version',exact:true}).click();await expect(h).toBeVisible();
});

test('live preview stays visible while advanced controls scroll and names remain text',async({page})=>{
 const h=await open(page),preview=h.locator('.ph-live-preview');const before=(await preview.boundingBox())!;
 await h.getByText('Advanced shade controls',{exact:true}).click();await h.getByLabel('Opacity curve',{exact:true}).selectOption('sineBoth');await h.getByLabel('Opacity curve',{exact:true}).scrollIntoViewIfNeeded();expect(await preview.boundingBox()).toEqual(before);
 await h.getByLabel('Live ramp preview',{exact:true}).selectOption('saturation');await expect(preview.getByRole('group',{name:'Preview Saturation ramp',exact:true})).toBeVisible();
 await h.getByLabel('Generated palette name',{exact:true}).fill('<img src=x onerror="window.badPaletteName=true">');await h.getByRole('button',{name:'Create palette from ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('Palette saved');expect(await page.evaluate(()=>(window as any).badPaletteName)).toBeUndefined();
});
test('both storage failures are reported honestly and PNG export remains available',async({page})=>{
 await page.addInitScript(()=>{Storage.prototype.setItem=function(){throw new DOMException('Full','QuotaExceededError');};const open=indexedDB.open.bind(indexedDB);indexedDB.open=function(name,version){if(name==='PiskelPreferenceFallback'||name==='PiskelPaletteFallback')throw new DOMException('Blocked','SecurityError');return version===undefined?open(name):open(name,version);};});
 const h=await open(page);await h.getByRole('button',{name:'Create palette from ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('this visit only');
 const pending=page.waitForEvent('download');await h.getByRole('button',{name:'Export PNG',exact:true}).click();expect((await pending).suggestedFilename()).toMatch(/\.png$/);
});
