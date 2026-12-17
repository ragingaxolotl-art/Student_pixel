import {test,expect} from '@playwright/test';
import {openEditor} from './editor-helpers';
for(const mode of ['custom','normal'])test(`${mode}: full local storage still creates, selects and reloads a palette`,async({page})=>{
 await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='piskel.palettes')throw new DOMException('Full','QuotaExceededError');return original.call(this,key,value);};});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await openEditor(page);
 let root:any=page;
 if(mode==='normal'){await page.getByRole('tab',{name:'Student version',exact:true}).click();await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');root=(await(await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!;}
 await root.locator('.create-palette-button').click();await root.locator('[name="palette-name"]').fill('Storage test palette');await root.locator('[name="palette-name"]').dispatchEvent('input');await root.locator('.create-palette-actions [data-action="submit"]').click();
 await expect(root.locator('#user-message')).toContainText('Palette saved in browser database');expect(await root.evaluate(()=>window.pskl.app.paletteService.getPalettes().some((p:any)=>p.name==='Storage test palette'))).toBe(true);
 await page.reload();if(mode==='normal'){await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');root=(await(await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!;}
 await expect.poll(()=>root.evaluate(()=>window.pskl?.app.paletteService?.getPalettes().some((p:any)=>p.name==='Storage test palette'))).toBe(true);expect(errors).toEqual([]);
});
