import type { InputSystem } from '../systems/InputSystem';
import type { Settings } from '../systems/SaveSystem';
export class GameUI {
 overlay:HTMLDivElement; hud:HTMLDivElement; controls:HTMLDivElement;
 constructor(private root:HTMLElement,private input:InputSystem){
  this.overlay=document.createElement('div');this.overlay.className='forest-overlay';
  this.hud=document.createElement('div');this.hud.className='forest-hud';this.hud.setAttribute('aria-live','polite');
  this.controls=document.createElement('div');this.controls.className='forest-controls';
  const stick=document.createElement('div');stick.className='forest-stick';stick.setAttribute('aria-label','Joystick: arraste para caminhar');stick.innerHTML='<span></span>';
  const move=(e:PointerEvent)=>{const r=stick.getBoundingClientRect();input.axis=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/(r.width/2)));stick.firstElementChild?.setAttribute('style',`transform:translateX(${input.axis*26}px)`);};
  stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);move(e);};stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))move(e);};
  stick.onpointerup=stick.onpointercancel=()=>{input.axis=0;stick.firstElementChild?.removeAttribute('style');};this.controls.append(stick);
  for(const [key,label,icon] of [['run','Correr','»'],['crouch','Agachar','↓'],['interact','Interagir','E'],['attack','Faca','F'],['rope','Corda','R'],['jump','Pular','↑']]){
   const b=document.createElement('button');b.type='button';b.className=`forest-control-${key}`;b.innerHTML=`<strong>${icon}</strong><span>${label}</span>`;b.setAttribute('aria-label',label);b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input.set(key,true);};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>input.set(key,false);this.controls.append(b);
  }
  root.append(this.hud,this.overlay,this.controls);this.controls.hidden=true;
 }
 message(text:string){if(this.hud.textContent!==text)this.hud.textContent=text;}
 panel(title:string,body:string,buttons:[string,()=>void][]){
  this.overlay.replaceChildren();this.overlay.hidden=false;this.controls.hidden=true;
  const card=document.createElement('div');card.className='forest-card';
  const eyebrow=document.createElement('small');eyebrow.textContent='MAIS TRILHA · MENOS ESTRESSE';
  const h=document.createElement('h2');h.textContent=title;const p=document.createElement('p');p.textContent=body;card.append(eyebrow,h,p);
  for(const [label,action] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;card.append(b);}
  this.overlay.append(card);
 }
 play(){this.overlay.hidden=true;this.controls.hidden=false;this.root.classList.add('is-playing');this.input.clear();this.root.focus({preventScroll:true});}
 reward(code:string,percent:number,validUntil:string,back:()=>void){
  this.panel('Desconto desbloqueado!',`Seu desconto de ${percent}%:\n${code}${validUntil?`\n\nVálido até ${new Date(validUntil).toLocaleDateString('pt-BR')}.`:''}`,[['Copiar desconto',()=>void navigator.clipboard.writeText(code)],['Conhecer as trilhas',()=>window.open('/agenda','_self')],['Voltar ao menu',back]]);
  this.overlay.firstElementChild?.classList.add('forest-reward');
 }
 cutscene(lines:string[],done:()=>void){
  this.overlay.replaceChildren();this.overlay.hidden=false;this.controls.hidden=true;const scene=document.createElement('div');scene.className='forest-victory-scene';const actor=document.createElement('div');actor.className='forest-victory-actor';const glow=document.createElement('i');const caption=document.createElement('blockquote');caption.textContent=lines[0];const skip=document.createElement('button');skip.type='button';skip.textContent='Pular cena';scene.append(glow,actor,caption,skip);this.overlay.append(scene);
  let frame=0;const advance=()=>{actor.style.backgroundPosition=`-${(frame%4)*128}px -${Math.floor(frame/4)*128}px`;caption.textContent=lines[Math.min(lines.length-1,Math.floor(frame/4))];frame++;if(frame>=12)finish()};const timer=window.setInterval(advance,650);const finish=()=>{window.clearInterval(timer);done()};skip.onclick=finish;advance();
 }
 transition(options:{type:'fade'|'cutscene'|'video';duration:number;videoUrl:string;title:string;caption:string;skippable:boolean},done:()=>void){
  this.overlay.replaceChildren();this.overlay.hidden=false;this.controls.hidden=true;const wrap=document.createElement('div');wrap.className=`forest-transition forest-transition-${options.type}`;const content=document.createElement('div');const title=document.createElement('h2');title.textContent=options.title;const caption=document.createElement('p');caption.textContent=options.caption;content.append(title,caption);wrap.append(content);let finished=false;const finish=()=>{if(finished)return;finished=true;done()};
  if(options.type==='video'&&options.videoUrl){const video=document.createElement('video');video.src=options.videoUrl;video.autoplay=true;video.playsInline=true;video.controls=false;video.onended=finish;video.onerror=()=>window.setTimeout(finish,1200);wrap.prepend(video);void video.play().catch(()=>{});}else window.setTimeout(finish,Math.max(500,options.duration*1000));
  if(options.skippable){const skip=document.createElement('button');skip.type='button';skip.textContent='Pular';skip.onclick=finish;wrap.append(skip);}this.overlay.append(wrap);
 }
 settings(settings:Settings,changed:()=>void,back:()=>void){
  this.panel('Configurações','A/D ou setas: caminhar · Shift: correr · Espaço: pular · S: agachar · W/S: escada · E: interagir · F: faca · R: corda ou laço · Esc: pausa.',[['Voltar',back]]);
  const card=this.overlay.firstElementChild!;
  const volume=document.createElement('input');volume.type='range';volume.min='0';volume.max='1';volume.step='.05';volume.value=String(settings.volume);volume.setAttribute('aria-label','Volume');volume.oninput=()=>{settings.volume=Number(volume.value);changed();};
  const label=document.createElement('label');label.textContent='Volume';label.append(volume);card.append(label);
  const quality=document.createElement('select');quality.setAttribute('aria-label','Qualidade gráfica');for(const [value,name] of [['low','Baixa'],['medium','Média'],['high','Alta']]){const o=document.createElement('option');o.value=value;o.textContent=name;quality.append(o);}quality.value=settings.quality;quality.onchange=()=>{settings.quality=quality.value as Settings['quality'];changed();};card.append(quality);
  const subtitle=document.createElement('button');subtitle.textContent=`Legendas: ${settings.subtitles?'ligadas':'desligadas'}`;subtitle.onclick=()=>{settings.subtitles=!settings.subtitles;changed();subtitle.textContent=`Legendas: ${settings.subtitles?'ligadas':'desligadas'}`;};card.append(subtitle);
 }
 destroy(){this.overlay.remove();this.hud.remove();this.controls.remove();}
}
