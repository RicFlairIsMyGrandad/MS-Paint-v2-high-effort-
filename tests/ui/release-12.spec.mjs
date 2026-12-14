import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.goto('/');
  await page.waitForFunction(()=>window.paintplus);
});

test('both curves and tip mirror pixel for pixel even outside the text box',async({page})=>{
  const result=await page.evaluate(async()=>{
    const {textLayout}=await import('/src/core/editable.js');
    paintplus.editText(null,{x:100,y:50});
    const editor=paintplus.textEditor;
    editor.insertPlainText('Hello mate,\nhow are you?');
    editor.changeStyle({bubble:true,tailTipX:-10,tailPosition:29,tailWidth:20});
    const snapshot=()=>{
      const o=editor.object,layout=textLayout(o);
      const data=o.source.getContext('2d').getImageData(0,0,o.width,o.height).data;
      return {data,width:o.width,bodyX:o.x+layout.bodyX,height:o.height,top:layout.bodyHeight-2};
    };
    const a=snapshot();
    document.querySelector('#flip-tail').click();
    const b=snapshot();
    let mismatches=0,ink=0;
    for(let y=a.top;y<a.height;y++)for(let x=0;x<a.width;x++){
      const left=a.data[(a.width*y+x)*4+3],right=b.data[(b.width*y+b.width-x-1)*4+3];
      if(left!==right)mismatches++;
      if(left)ink++;
    }
    document.querySelector('#flip-tail').click();
    const c=snapshot();
    return [mismatches,ink>30,a.bodyX===b.bodyX,a.data.every((v,i)=>c.data[i]===v)];
  });
  expect(result).toEqual([0,true,true,true]);
});

test('font choice returns typing focus, sizes survive Enter and clicks use drawn lines',async({page})=>{
  await page.evaluate(()=>paintplus.editText(null,{x:80,y:70}));
  await page.keyboard.type('small');
  const field=page.locator('#text-size');
  const height=()=>page.evaluate(()=>{
    const canvas=paintplus.textEditor.highlight;
    const alpha=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    return alpha.filter((v,i)=>i%4===3&&v>0).length;
  });
  const small=await height();
  for(const size of ['40','60']){
    await field.click();await field.press('Control+a');await field.pressSequentially(size,{delay:75});
    await expect(field).toHaveValue(size);
    await field.press('Enter');
    expect(await height()).toBeGreaterThan(small*2);
    if(size==='40'){
      await page.locator('#text-font').click();await page.locator('#font-options').getByRole('option',{name:'PaintPlus Inter',exact:true}).click();
      await expect(page.locator('#text-content')).toBeFocused();
      await page.keyboard.type('X');
    }else{
      await page.keyboard.press('Enter');await page.keyboard.type('BIG');
    }
  }
  expect(await page.evaluate(()=>paintplus.textEditor.object.textRuns.map(r=>[r.text,r.fontSize,r.font]))).toEqual([
    ['small',12,'Segoe UI'],['X',40,'PaintPlus Inter'],['\nBIG',60,'PaintPlus Inter']
  ]);
  const box=await page.locator('#text-content').boundingBox();
  const ys=await page.evaluate(async()=> {
    const {textLayout}=await import('/src/core/editable.js');
    return textLayout(paintplus.textEditor.object).rows.map(r=>r.baseline-7);
  });
  await page.mouse.click(box.x+12,box.y+ys[0]);
  await expect(field).toHaveValue('12');
  await page.mouse.click(box.x+45,box.y+ys[1]);
  await expect(field).toHaveValue('60');
  await page.keyboard.type('z');
  expect(await page.evaluate(()=>paintplus.textEditor.object.text)).toContain('BzIG');
});

test('resize hides text caret until typing resumes inside same box',async({page})=>{
  await page.evaluate(()=>paintplus.editText());
  await page.keyboard.type('test');
  const rect=await page.locator('#text-content').boundingBox();
  await page.mouse.move(rect.x+rect.width,rect.y+rect.height);
  await page.mouse.down();await page.mouse.move(rect.x+rect.width+50,rect.y+rect.height+10);
  await expect(page.locator('.text-highlight')).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('.text-highlight')).toBeHidden();
  await page.keyboard.type('!');
  await expect(page.locator('.text-highlight')).toBeVisible();
  expect(await page.evaluate(()=>paintplus.textEditor.object.text)).toBe('test!');
});

test('wand tolerance grows and shrinks an untouched mask and held steps stop on release',async({page})=>{
  await page.evaluate(()=>{
    const ctx=paintplus.doc.activeLayer.canvas.getContext('2d');
    ctx.fillStyle='#ff0000';ctx.fillRect(10,10,20,20);
    ctx.fillStyle='#ff0200';ctx.fillRect(30,10,30,20);
    paintplus.setTool('wand');paintplus.editor.selectWand({x:15,y:15});
  });
  const count=()=>page.evaluate(()=>paintplus.editor.wandSelection.mask.reduce((n,v)=>n+v,0));
  expect(await count()).toBe(400);
  const plus=page.locator('.wand-options .steps button').last();
  await plus.hover();await page.mouse.down();
  await expect.poll(count).toBe(1000);
  await page.mouse.up();
  const field=page.locator('#wand-tolerance'),value=await field.inputValue();
  await page.waitForTimeout(180);await expect(field).toHaveValue(value);
  await field.fill('0');
  expect(await count()).toBe(400);
  await page.evaluate(()=>paintplus.finishSelection());
  expect(await page.evaluate(()=>[...paintplus.doc.activeLayer.canvas.getContext('2d').getImageData(31,11,1,1).data])).toEqual([255,2,0,255]);
});

test('hard cutout on solid paper leaves no fringe on confirmation or background change',async({page})=>{
  await page.evaluate(()=>{
    const ctx=paintplus.doc.activeLayer.canvas.getContext('2d');
    ctx.fillStyle='red';ctx.fillRect(0,0,731,411);
    const c=document.createElement('canvas');c.width=c.height=128;
    const ink=c.getContext('2d');ink.fillStyle='#329b5a';
    for(let y=0;y<128;y++)for(let x=0;x<128;x++)if(Math.hypot(x-63.5,y-63.5)<40)ink.fillRect(x,y,1,1);
    paintplus.doc.insert(c,'Mouse',false,{aiCutout:true,x:50,y:50});
    paintplus.setTool('move',{preserveSelection:true});paintplus.editor.render();
  });
  const box=await page.locator('#display').boundingBox();
  await page.mouse.move(box.x+178,box.y+178);await page.mouse.down();
  await page.mouse.move(box.x+114,box.y+114,{steps:5});await page.mouse.up();
  expect(await page.evaluate(()=>paintplus.doc.selectedObjects[0].width)).toBe(64);
  const preview=await page.evaluate(()=>paintplus.doc.composite().toDataURL());
  await page.mouse.click(box.x+250,box.y+180);
  expect(await page.evaluate(()=>paintplus.doc.selected.length)).toBe(0);
  expect(await page.evaluate(()=>paintplus.doc.composite().toDataURL())).toBe(preview);
  expect(await page.evaluate(()=>{
    const d=paintplus.doc,bg=d.layers[0].canvas.getContext('2d');
    bg.fillStyle='blue';bg.fillRect(0,0,731,411);
    const data=d.composite().getContext('2d').getImageData(50,50,64,64).data;
    let stray=0;
    for(let i=0;i<4096;i++){
      const [r,g,b]=data.subarray(4*i,4*i+3);
      if(r===0&&g===0&&b===255)continue;
      if(r!==50||g!==155||b!==90||Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)>21)stray++;
    }
    return stray;
  })).toBe(0);
});
