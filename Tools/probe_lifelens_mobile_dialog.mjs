// Actual user input for the standard 390×844 2.5D field; do not tap inert controls
// behind a native modal or pass off automation timeouts as input latency.
import assert from 'node:assert/strict';

export async function observeMobileModalTouches(send) {
  const read = async expression => {
    const result = await send('Runtime.evaluate', {expression, returnByValue: true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const tap = async (x, y) => {
    await send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x,y}]});
    await send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  };
  await send('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:1});
  await read(`(() => {
    window.mobileDialogClock={touch:0,last:null,opened:0};
    addEventListener('touchstart',e=>{
      if(e.isTrusted)window.mobileDialogClock.touch=performance.now();
    },{capture:true,passive:true});
    new MutationObserver(()=>{
      const name=document.querySelector('dialog[open] h2')?.textContent??null;
      const clock=window.mobileDialogClock;
      if(name!==clock.last){clock.last=name;clock.opened=performance.now();}
    }).observe(document.body,{childList:true,attributes:true,subtree:true});
  })()`);
  const waitTitle = async wanted => {
    const stop=Date.now()+4000;
    do {
      const value=await read('document.querySelector("dialog[open] h2")?.textContent??null');
      if(value===wanted)return;
      await new Promise(resolve=>setTimeout(resolve,25));
    } while(Date.now()<stop);
    throw Error('dialog title not reached: '+wanted);
  };
  const results=[];
  for(const [label,title] of [['주민','주민'],['기록','최근 관찰'],['메뉴','관찰 메뉴']]){
    const center=await read(`(()=>{const b=[...document.querySelectorAll('.mobile-navigation button')].find(e=>e.textContent.trim()===${JSON.stringify(label)});const r=b?.getBoundingClientRect();return r?[r.x+r.width/2,r.y+r.height/2]:null})()`);
    assert(center,'visible mobile navigation: '+label);
    await tap(...center);await waitTitle(title);
    const opened=await read('({modal:!!document.querySelector("dialog:modal"),trusted:window.mobileDialogClock.touch>0,ms:window.mobileDialogClock.opened-window.mobileDialogClock.touch})');
    assert(opened.modal&&opened.trusted&&opened.ms>=0,'fresh trusted tap must open a native modal');
    // Respect even an unreduced-motion sheet entrance; check at the settled location.
    await new Promise(resolve=>setTimeout(resolve,220));
    const edge=await read(`(()=>{const b=document.querySelector('dialog[open] .mobile-modal-close'),r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2-23;
      const back=document.querySelector('dialog[open] .mobile-modal-back')?.getBoundingClientRect();
      return {x,y,w:r.width,h:r.height,back:back?[back.width,back.height]:null,inside:b.contains(document.elementFromPoint(x,y))}})()`);
    results.push({label,opened,edge});
    if(!edge.inside || edge.w<48 || edge.h<48 || (edge.back && Math.min(...edge.back)<48)){
      throw Error('48 CSS-pixel mobile hit target missing: '+JSON.stringify(results));
    }
    await tap(edge.x,edge.y);await waitTitle(null);
  }
  return results;
}
