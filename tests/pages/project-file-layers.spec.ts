import {test, expect} from '@playwright/test';
import fs from 'node:fs/promises';

test('Student version batch review shows every original layer and frame and downloads the complete project', async ({page}) => {
  await page.goto('./?editor=normal');
  await expect(page.getByRole('tab', {name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');
  const root=(await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!;
  await expect(root.locator('#loading-mask')).toBeHidden();
  const projects=await page.evaluate(()=>{
    const s=window.pskl;
    return ['Alice Smith','Bob Jones','Carla Ruiz'].map((student,studentIndex)=>{
      const p=new s.model.Piskel(8,8,12,new s.model.piskel.Descriptor('New Piskel','Layer review'));
      ['Background','Body','Highlights'].forEach((name,layerIndex)=>{
        const layer=new s.model.Layer(name);
        layer.setOpacity(layerIndex===1?0.5:1);
        for(let frameIndex=0;frameIndex<3;frameIndex++) {
          const frame=new s.model.Frame(8,8);
          frame.setPixel(layerIndex+1,frameIndex+1,['#ff0000','#00ff00','#0000ff'][studentIndex]);
          layer.addFrame(frame);
        }
        p.addLayer(layer);
      });
      return {name:`New Piskel-20261209-110630 - ${student}.piskel`,raw:s.utils.serialization.Serializer.serialize(p)};
    });
  });
  await root.evaluate(projects=>{
    const transfer=new DataTransfer();
    projects.forEach(p=>transfer.items.add(new File([p.raw],p.name)));
    document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  },projects);
  const picker=page.getByRole('combobox',{name:'Piskel file and student'});
  await expect(picker).toBeEnabled();
  await expect(picker.locator('option')).toHaveCount(3);
  for(let index=0;index<3;index++) {
    await picker.selectOption(String(index));
    await expect(root.locator('[data-test-id="layer-name"]')).toHaveText(['Highlights','Body','Background']);
    await root.locator('[data-test-id="layer-name"]').filter({hasText:/^Body$/}).click();
    expect(await root.evaluate(()=>{
      const c=window.pskl.app.piskelController;
      return {name:c.getCurrentLayer().getName(),opacity:c.getCurrentLayer().getOpacity(),frames:c.getCurrentLayer().getFrames().length};
    })).toEqual({name:'Body',opacity:0.5,frames:3});
    expect(await root.evaluate(()=>{
      const c=window.pskl.app.piskelController;
      return c.getLayers().map((layer:any,layerIndex:number)=>layer.getFrames().map((frame:any,frameIndex:number)=>frame.getPixel(layerIndex+1,frameIndex+1)));
    })).toEqual(Array.from({length:3},()=>Array(3).fill([0xff0000ff,0xff00ff00,0xffff0000][index])));
  }
  await root.locator('[data-setting="save"]').click();
  await root.locator('[data-test-id="save-file-download-button"]').click();
  const dialog=root.locator('.download-name-dialog');
  await dialog.getByLabel('Name',{exact:true}).fill('Reviewed drawing');
  await dialog.getByLabel('Version',{exact:true}).fill('1');
  const waiting=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Download',exact:true}).click();
  const downloaded=JSON.parse(await fs.readFile((await (await waiting).path())!,'utf8'));
  expect(downloaded.piskel.layers.map((layer:string)=>JSON.parse(layer).name)).toEqual(['Background','Body','Highlights']);
  expect(downloaded.piskel.layers.map((layer:string)=>JSON.parse(layer).frameCount)).toEqual([3,3,3]);
});
