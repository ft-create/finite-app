// Enlarge an existing interactive panel without browser-fullscreen permission.
// The controls and measurement labels move together and return to their place.
export function expandPanel(content,{title='Full view',trigger,signal,onClose}={}){
  if(!content?.isConnected||signal?.aborted)return null;
  const parent=content.parentNode, root=content.getRootNode();
  const dialog=document.createElement('dialog');
  if(typeof dialog.showModal!=='function')return null;
  const style=document.createElement('style');style.textContent=`.finite-expanded-panel{box-sizing:border-box;width:min(1440px,96vw);max-width:96vw;height:94dvh;max-height:94dvh;padding:18px;border:1px solid #74756F;border-radius:20px;background:#BDBEB9;color:#111111;overflow:auto;overscroll-behavior:contain}.finite-expanded-panel::backdrop{background:rgba(3,5,9,.85);backdrop-filter:blur(8px)}.finite-expanded-heading{position:sticky;top:-18px;z-index:10;background:#BDBEB9;padding:10px 0;display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:16px}.finite-expanded-heading h2{font:400 17px/1.4 'Hanken Grotesk',system-ui,sans-serif;margin:0}.finite-expanded-heading button{min-height:44px;border:1px solid #74756F;border-radius:12px;padding:10px 16px;background:#D1D2CD;color:#111111;cursor:pointer}.finite-expanded-panel .explorer,.finite-expanded-panel .journey{margin:0;max-width:none}.finite-expanded-panel .viewport{min-height:45vh}.finite-expanded-panel .perspective-scene{--scene-height:52vh}.finite-expanded-panel .workbench{margin:0}.finite-expanded-panel [data-action=fullscreen],.finite-expanded-panel .expand-panel{display:none!important}.finite-expanded-panel .flight>header{padding:16px 24px}.finite-expanded-panel .flight>header .eyebrow{display:none}.finite-expanded-panel .flight>header h1{font-size:24px}.finite-expanded-panel .flight>header p{margin-top:8px}@media(max-width:600px){.finite-expanded-panel{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;padding:12px}}`;
  dialog.className='finite-expanded-panel';dialog.setAttribute('aria-label',title);
  const header=document.createElement('header');header.className='finite-expanded-heading';
  const heading=document.createElement('h2');heading.textContent=title;
  const close=document.createElement('button');close.type='button';close.textContent='Close view';header.append(heading,close);dialog.append(style,header);
  const place=document.createElement('div');place.style.height=content.getBoundingClientRect().height+'px';parent.insertBefore(place,content);
  const overflow=document.body.style.overflow;let restored=false;const viewers=[...content.querySelectorAll('finite-3d')];viewers.forEach(v=>v.setAttribute('data-panel-expanded','true'));
  const restore=()=>{if(restored)return;restored=true;viewers.forEach(v=>v.removeAttribute('data-panel-expanded'));if(place.parentNode)place.replaceWith(content);dialog.remove();document.body.style.overflow=overflow;signal?.removeEventListener('abort',end);onClose?.();if(trigger?.isConnected)trigger.focus({preventScroll:true});};
  const end=()=>{if(dialog.open)dialog.close();restore();};
  close.addEventListener('click',end);dialog.addEventListener('close',restore,{once:true});signal?.addEventListener('abort',end,{once:true});
  root.append(dialog);dialog.append(content);document.body.style.overflow='hidden';
  try{dialog.showModal();close.focus();}catch{restore();return null;}
  return{close:end};
}
