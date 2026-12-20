import {test,expect} from '@playwright/test';

for(const mode of ['normal','custom']){
  test(mode+' keeps square Studio tools on the right, clear of the preview and settings',async({page})=>{
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4500);
    await page.goto('./?editor='+mode);
    const root=mode==='normal'?page.frameLocator('#normal-piskel-editor'):page;
    const rail=root.locator('.action-rail');
    await expect(rail).toBeVisible();
    await expect(root.locator('[data-open-puppet]')).toHaveCount(1);
    for(const height of [900,720,800]){
      await page.setViewportSize({width:1280,height});
      await expect(rail.locator('[data-open-layouts]')).toBeInViewport({ratio:.99});
      await expect.poll(async()=>rail.evaluate(el=>{
        const rects=[...el.querySelectorAll('[data-setting],button')].map(b=>b.getBoundingClientRect());
        const eye=document.querySelector('[data-toggle-layouts]')!.getBoundingClientRect();
        return rects.every((r,i)=>r.x>window.innerWidth-50 && Math.abs(r.width-r.height)<1 && r.top>=(i?rects[i-1].bottom:eye.bottom));
      })).toBeTruthy();
    }
    if(mode==='custom'){
      const minus=(await root.locator('.layer-preview-tabs [data-mode="subtract"]').boundingBox())!;
      const eye=(await root.locator('[data-toggle-layouts]').boundingBox())!;
      expect(eye.x).toBe(minus.x);
      expect(eye.y).toBe(minus.y+minus.height+3);
    }
    for(const id of ['puppet','particles','tiles','edge-dither','layouts']){
      await rail.locator('[data-open-'+id+']').click();
      await expect(root.locator('#dialog-container-wrapper.show')).toBeVisible();
      await root.locator('#dialog-container .dialog-close').first().evaluate((b:HTMLButtonElement)=>b.click());
      await expect(root.locator('#dialog-container-wrapper.show')).toHaveCount(0);
    }
    await rail.locator('[data-open-assets]').click();
    await expect(root.locator('#asset-library')).toBeVisible();
    await root.locator('[data-asset-action="close"]').click();
    await rail.locator('[data-setting="resize"]').click();
    await expect(root.locator('.right-sticky-section.expanded')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
test('Student previews and applies dithering and can create and hide guide layers without switching editors', async({page})=>{
  page.setDefaultTimeout(4500);
  await page.goto('./?editor=normal');
  const iframe=page.locator('#normal-piskel-editor');
  const root=(await(await iframe.elementHandle())!.contentFrame())!;
  await expect(root.locator('[data-open-edge-dither]')).toBeVisible();
  await root.evaluate(()=>{
    const c=window.pskl.app.piskelController;
    const f=c.getCurrentFrame();
    for(let y=0;y<f.getHeight();y++)for(let x=0;x<f.getWidth();x++) f.setPixel(x,y,x<16?0xff0000ff:0xffff0000);
  });
  const capture=()=>root.evaluate(()=>Array.from(window.pskl.app.piskelController.getCurrentFrame().getPixels()));
  const original=await capture();
  await root.locator('[data-open-edge-dither]').click();
  await root.locator('.pixel-dialog [data-apply]').click();
  expect(await capture()).not.toEqual(original);
  await root.locator('[data-open-layouts]').click();
  await root.getByRole('button',{name:'Frame',exact:true}).click();
  await root.locator('.pixel-dialog [data-apply]').click();
  await root.locator('[data-toggle-layouts]').click();
  expect(await root.evaluate(()=>window.pskl.app.piskelController.getLayers().map((l:any)=>!!l.rowState.hidden))).toEqual([false,true,true]);
  await expect(iframe).toBeVisible();
});
