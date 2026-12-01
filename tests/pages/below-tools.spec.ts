import {test,expect} from '@playwright/test';
import {openEditor} from './editor-helpers';
for(const side of ['left','right'])test(`panels dock below Tools on the ${side}, resize and persist`,async({page})=>{
 await openEditor(page);
 if(side==='right'){await page.getByRole('button',{name:'Move Tools panel',exact:true}).click();await page.getByRole('button',{name:'Dock right',exact:true}).click();}
 await page.getByRole('button',{name:'Move Palettes panel',exact:true}).click();await page.getByRole('button',{name:'Dock below Tools',exact:true}).click();
 const tools=page.locator('#tool-section');const palettes=page.locator('.palettes-list-container');const t=(await tools.boundingBox())!,p=(await palettes.boundingBox())!;expect(p.y).toBeGreaterThanOrEqual(t.y+t.height);expect(Math.abs(p.x-t.x)).toBeLessThan(8);
 expect(await tools.evaluate(n=>n.closest('[data-dock]')?.getAttribute('data-dock'))).toBe(side);
 const grip=page.getByRole('separator',{name:'Resize tools height',exact:true});await expect(grip).toBeVisible();await grip.focus();await page.keyboard.press('ArrowDown');expect((await tools.boundingBox())!.height).toBe(t.height+10);
 await page.reload();await expect(tools).toBeVisible();expect(await page.evaluate(()=>window.pskl.app.workspaceController.state.toolsStacked)).toBe(true);
 await page.getByRole('button',{name:'Move Tools panel',exact:true}).click();await page.getByRole('button',{name:'Use full-height Tools column',exact:true}).click();expect(await page.evaluate(()=>window.pskl.app.workspaceController.state.toolsStacked)).toBe(false);
});
