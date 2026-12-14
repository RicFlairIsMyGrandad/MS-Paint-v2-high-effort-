import {test, expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.goto('/');
  await page.waitForFunction(()=>window.paintplus);
});

test('resized cutout retains partial alpha and no red matte after commit and recolour',async({page})=>{
  for(const base of [false,true]){
    const pixels=await page.evaluate(async base=>{
      const {PaintDocument}=await import('/src/core/document.js');
      const d=paintplus.doc=new PaintDocument(32,32,()=>paintplus.changedUI());
      paintplus.color2=d.color2='#ff0000';
      const background=d.activeLayer.canvas.getContext('2d');
      background.fillStyle='red';background.fillRect(0,0,32,32);
      if(!base){
        d.addLayer();
        const matte=d.activeLayer.canvas.getContext('2d');
        matte.fillStyle='red';matte.fillRect(0,0,32,32);
      }
      const c=document.createElement('canvas');c.width=c.height=20;
      const ctx=c.getContext('2d');
      ctx.fillStyle='rgba(0,255,0,0.5)';ctx.fillRect(1,1,18,18);
      d.insert(c,'Cutout',false,{aiCutout:true,width:12,height:12});
      const pixel=c=>Array.from(c.getContext('2d').getImageData(6,6,1,1).data);
      const before=pixel(d.composite());
      paintplus.finishSelection();
      const after=pixel(d.composite());
      background.fillStyle='blue';background.fillRect(0,0,32,32);
      return [before,after,pixel(d.activeLayer.canvas),pixel(d.composite())];
    },base);
    expect(pixels[1]).toEqual(pixels[0]);
    expect(pixels[2]).toEqual([0,255,0,128]);
    expect(pixels[3]).toEqual([0,128,127,255]);
  }
});

test('layer focus clears lifted pixels and named groups survive file input',async({page})=>{
  await page.click('[data-action=new-layer]');
  await page.evaluate(()=>paintplus.doc.selectRegion({x:1,y:1,width:12,height:12}));
  const rows=page.locator('.layer-row');
  await rows.last().click();
  expect(await page.evaluate(()=>[paintplus.doc.selected.length,!!paintplus.doc.transientSelection])).toEqual([0,false]);
  await rows.first().click({modifiers:['Control']});
  await page.click('[data-action=toggle-group]');
  await page.locator('.layer-group-header').dblclick();
  await page.fill('#group-name','Faces');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#group-name').press('Enter');
  const data=await page.evaluate(async()=>{
    const bytes=await paintplus.exportBytes('paintplus');
    paintplus.doc.dirty=false;
    await paintplus.newDocument();
    return Array.from(bytes);
  });
  await page.locator('#open-input').setInputFiles({name:'Faces.paintplus',mimeType:'application/json',buffer:Buffer.from(data)});
  await expect(page.locator('.layer-group-header')).toHaveText('Faces');
  await page.locator('.layer-group-header').click();
  await page.click('[data-action=toggle-group]');
  await expect(page.locator('.layer-group-header')).toHaveCount(0);
});

test('palette ignores active slot, label toggles, library keys immediately and preserves alpha',async({page})=>{
  await page.click('[data-action=color2]');
  await page.click('[data-color="#ff7f27"]');
  await page.locator('[data-color="#ed1c24"]').click({button:'right'});
  await page.click('.transparent-toggle');
  await expect(page.locator('#selection-transparent')).toBeChecked();
  const result=await page.evaluate(async()=>{
    const a=paintplus;
    a.prefs.assetOwnLayer=false;
    const c=document.createElement('canvas');c.width=2;c.height=1;
    const ctx=c.getContext('2d');ctx.fillStyle=a.color2;ctx.fillRect(0,0,1,1);
    ctx.fillStyle='rgba(0,0,255,0.5)';ctx.fillRect(1,0,1,1);
    a.library.url=async()=>c.toDataURL();
    const o=await a.library.insert('hero');
    return [a.color1,o.transparentColor,...a.doc.composite().getContext('2d').getImageData(0,0,2,1).data];
  });
  expect(result).toEqual(['#ff7f27','#ed1c24',255,255,255,255,127,127,255,255]);
});

test('font preview, preset steps, mirrored bubble and mixed-size caret use rendered rows',async({page})=>{
  await page.evaluate(()=>paintplus.editText());
  await page.fill('#text-content','abc\nxyz');
  await page.fill('#text-size','48');
  const steps=page.locator('.steps').filter({has:page.locator('#text-size')});
  await steps.getByText('+',{exact:true}).click();
  await expect(page.locator('#text-size')).toHaveValue('72');
  await steps.getByText('−',{exact:true}).click();
  await steps.getByText('−',{exact:true}).click();
  await expect(page.locator('#text-size')).toHaveValue('36');
  await page.check('#text-bubble');
  await page.click('#flip-tail');
  expect(await page.evaluate(()=>paintplus.textEditor.object.tailTipX)).toBeGreaterThan(130);
  await page.click('#preview-font');
  await page.fill('#font-sample','Testing');
  await expect(page.locator('#font-sample')).toHaveCSS('font-size','42px');
  await page.getByText('Done',{exact:true}).click();
  expect(await page.evaluate(async()=>{
    const {textLayout}=await import('/src/core/editable.js');
    const t=paintplus.textEditor;
    t.restoreSelection({start:4,end:7});t.changeStyle({fontSize:32});
    t.restoreSelection({start:7,end:7});t.captureSelection();t.position();
    const layout=textLayout(t.object),row=layout.rows.at(-1),ctx=t.highlight.getContext('2d');
    const x=Math.round(layout.paddingX+row.segments.reduce((n,r)=>n+r.width,0));
    return [row.segments[0].fontSize,ctx.getImageData(x,row.baseline,1,1).data[3]];
  })).toEqual([32,255]);
});

test('compact Quick Save and three solid handwriting colours',async({page})=>{
  await page.fill('#filename','14c7a');
  await expect(page.locator(".save-row .replace")).toHaveCSS("background-color","rgb(224, 0, 18)");
  await expect(page.locator('#export-format option:checked')).toHaveText('.png');
  expect((await page.locator('.quick-save').boundingBox()).width).toBeLessThan(190);
  const colours=await page.locator('.extra-group canvas').evaluate(canvas=>{
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const colours=new Set();
    for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]===255)colours.add(pixels.slice(i,i+3).join(','));
    return Array.from(colours).sort();
  });
  expect(colours).toEqual(['16,166,72','237,28,36','48,73,206']);
  await page.selectOption('#export-format','paintplus');
  await expect(page.locator('#export-format option:checked')).toHaveText('.paintplus');
});

test('scrolled oversized paste expands in either layer mode and retains source alpha',async({page})=>{
  for(const own of [false,true]){
    const result=await page.evaluate(async own=>{
      const a=paintplus;
      a.doc.dirty=false;await a.newDocument();
      a.doc.resizeCanvas(1200,820);
      a.editor.setZoom(2);a.editor.render();
      a.editor.viewport.scrollTo(400,200);
      a.prefs.assetOwnLayer=own;a.prefs.transparentSelection=true;a.prefs.growCanvasOnPaste=true;
      const c=document.createElement('canvas');c.width=1400;c.height=850;
      const ctx=c.getContext('2d');ctx.fillStyle='rgba(0,0,255,0.5)';ctx.fillRect(0,0,1,1);
      a.clipboard=c;
      await a.paste();
      const o=a.doc.selectedObjects[0];
      return [o.x>0,o.y>0,a.doc.width-o.x,a.doc.height-o.y,a.doc.layers.length,o.transparentColor,o.source.getContext('2d').getImageData(0,0,1,1).data[3]];
    },own);
    expect(result).toEqual([true,true,1400,850,own?2:1,'#ffffff',128]);
  }
});

test('canvas preview is dotted and does not change image bounds during drag',async({page})=>{
  const before=await page.locator('#display').boundingBox();
  const h=await page.locator('[data-canvas-handle=corner]').boundingBox();
  await page.mouse.move(h.x+h.width/2,h.y+h.height/2);
  await page.mouse.down();await page.mouse.move(h.x+43,h.y+35);
  expect(await page.locator('#display').boundingBox()).toEqual(before);
  await expect(page.locator('body > div[style*="dotted"]')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('body > div[style*="dotted"]')).toHaveCount(0);
  expect(await page.evaluate(()=>paintplus.doc.width)).toBeGreaterThan(731);
});

test('direct transforms keep the selection and width steps change by one',async({page})=>{
  await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=16;c.height=8;
    paintplus.doc.insert(c,'Test',true,{x:40,y:40});
  });
  for(const action of ['flip-h','flip-v','rotate-right','rotate-left'])await page.click('[data-action='+action+']');
  expect(await page.evaluate(()=>{const o=paintplus.doc.selectedObjects[0];return [o.flipH,o.flipV,o.angle%360];})).toEqual([true,true,0]);
  const start=await page.evaluate(()=>paintplus.width);
  await page.click('[data-action=thicker]');
  expect(await page.evaluate(()=>paintplus.width)).toBe(start+1);
  await page.click('[data-action=thinner]');
  expect(await page.evaluate(()=>paintplus.width)).toBe(start);
});

test('selection artwork has even centres and the Text outline fits inside its viewBox',async({page})=>{
  const positions=await page.locator('.selection-buttons button').evaluateAll(buttons=>buttons.map(button=>{
    const rect=button.getBoundingClientRect();return rect.left+rect.width/2;
  }));
  expect(positions).toHaveLength(3);
  expect(positions[1]-positions[0]).toBeCloseTo(positions[2]-positions[1],1);
  const margins=await page.locator('.selection-buttons [data-action="tool:text"] svg').evaluate(svg=>{
    const icon=svg.getBoundingClientRect(),ink=svg.querySelector('g').getBoundingClientRect();
    return [ink.left-icon.left,icon.right-ink.right,ink.top-icon.top,icon.bottom-ink.bottom];
  });
  expect(Math.min(...margins)).toBeGreaterThan(1);
});

test('two optional shapes persist, draw in one click and can be changed or removed',async({page})=>{
  const original=()=>page.locator('.tool-grid .tool-button').evaluateAll(buttons=>buttons.map(button=>{
    const rect=button.getBoundingClientRect();
    return [button.dataset.action,rect.x,rect.y];
  }));
  const six=await original();
  expect(six).toHaveLength(6);
  const settings=page.getByRole('button',{name:'Customize shape shortcuts'});
  const pins=page.locator('.tool-grid .pinned-shape');
  await expect(pins).toHaveCount(0);
  await settings.click();
  await expect(page.getByLabel('Top shape')).toContainText('Line');
  await expect(page.getByLabel('Bottom shape')).toContainText('Rectangle');
  await page.getByText('Add column',{exact:true}).click();
  expect(await original()).toEqual(six);
  await page.reload();
  await expect(pins).toHaveCount(2);
  const top=await pins.first().boundingBox(),bottom=await pins.last().boundingBox();
  expect(top.x).toEqual(bottom.x);
  expect(top.x).toBeGreaterThan(six[2][1]);
  await pins.last().click();
  const box=await page.locator('#display').boundingBox();
  await page.mouse.move(box.x+50,box.y+55);await page.mouse.down();
  await page.mouse.move(box.x+175,box.y+130);await page.mouse.up();
  expect(await page.evaluate(()=>paintplus.doc.selectedObjects[0].shapeName)).toBe('rectangle');
  await settings.click();
  await page.getByLabel('Top shape').click();
  await page.click('[data-pin=ellipse]');
  await page.getByLabel('Bottom shape').click();
  await page.click('[data-pin=heart]');
  await page.getByText('Save changes',{exact:true}).click();
  await pins.first().click();
  expect(await page.evaluate(()=>paintplus.shape)).toBe('ellipse');
  await settings.click();
  await page.getByText('Remove column',{exact:true}).click();
  await expect(pins).toHaveCount(0);
  expect(await original()).toEqual(six);
  await page.click('#shapes-menu');
  await expect(page.locator('#shapes-popup [data-shape=heart]')).toBeVisible();
});

test('all ten custom slots work independently of Off-white, Chr Key and Transp',async({page})=>{
  const choices=page.locator('.paint-choices button');
  await expect(choices).toHaveText(['Off-white','Chr Key','Transp']);
  const custom=page.locator('[data-palette-slot]');
  await expect(custom).toHaveCount(10);
  const last=await custom.last().boundingBox();
  expect((await choices.first().boundingBox()).y).toBeGreaterThan(last.y+last.height);
  await custom.last().click();
  await page.fill('#color-r','15');await page.fill('#color-g','25');await page.fill('#color-b','35');
  await page.click('#colors-ok');
  await expect(custom.last()).toHaveAttribute('data-color','#0f1923');
  await page.click('[data-action=color2]');
  await page.getByText('Off-white',{exact:true}).click();
  await page.getByText('Chr Key',{exact:true}).click({button:'right'});
  expect(await page.evaluate(()=>[paintplus.color1,paintplus.color2])).toEqual(['#fefefe','#1847F1']);
  await page.getByText('Transp',{exact:true}).click({button:'right'});
  expect(await page.evaluate(()=>paintplus.color2Transparent)).toBe(true);
  await page.getByText('Off-white',{exact:true}).click({button:'right'});
  expect(await page.evaluate(()=>[paintplus.color2,paintplus.color2Transparent])).toEqual(['#fefefe',false]);
});
