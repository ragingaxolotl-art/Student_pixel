import {test,expect,type Page} from '@playwright/test';
import {openEditor} from './editor-helpers';
async function collapse(page:Page,zone:string){
 await page.getByRole('button',{name:'Move Frames panel',exact:true}).click();
 const button=page.getByRole('button',{name:`Dock ${zone}`,exact:true});if(await button.isEnabled())await button.click();else await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Collapse Frames panel',exact:true}).click();
}
for(const zone of ['bottom','top','left','right'])test(`collapsed Frames opens and resizes from its ${zone} edge, then saves its height`,async({page})=>{
 await openEditor(page);await collapse(page,zone);
 const grip=page.getByRole('separator',{name:'Resize frames height',exact:true});await expect(grip).toBeVisible();
 const rect=(await grip.boundingBox())!,x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+(zone==='bottom'?-185:185),{steps:12});await page.mouse.up();
 await expect(page.getByRole('button',{name:'Collapse Frames panel',exact:true})).toBeVisible();
 const size=await page.locator('.frames-column').evaluate(n=>n.getBoundingClientRect().height);expect(size).toBeGreaterThan(185);
 await page.reload();await expect(page.getByRole('button',{name:'Collapse Frames panel',exact:true})).toBeVisible();expect(await page.locator('.frames-column').evaluate(n=>n.getBoundingClientRect().height)).toBe(size);
});
test('a click keeps Frames collapsed; Escape cancels a drag without losing its old size or artwork',async({page})=>{
 await openEditor(page);const before=await page.evaluate(()=>({sizes:window.pskl.app.workspaceSizeController.sizes,project:window.pskl.utils.SharedProjectState.capture().project}));await collapse(page,'bottom');
 const grip=page.getByRole('separator',{name:'Resize frames height',exact:true});await grip.click();await expect(page.getByRole('button',{name:'Expand Frames panel',exact:true})).toBeVisible();
 const b=(await grip.boundingBox())!,x=b.x+b.width/2,y=b.y+b.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-170,{steps:8});await expect(page.getByRole('button',{name:'Collapse Frames panel',exact:true})).toBeVisible();await page.keyboard.press('Escape');await page.mouse.up();
 await expect(page.getByRole('button',{name:'Expand Frames panel',exact:true})).toBeVisible();expect(await page.evaluate(()=>window.pskl.app.workspaceSizeController.sizes)).toEqual(before.sizes);expect(await page.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project)).toEqual(before.project);
 await grip.focus();await page.keyboard.press('ArrowUp');await expect(page.getByRole('button',{name:'Collapse Frames panel',exact:true})).toBeVisible();
});
