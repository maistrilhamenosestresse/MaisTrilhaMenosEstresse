import * as Phaser from 'phaser';
import { TrailScene } from './scenes/TrailScene';
import { OpeningScene } from './scenes/OpeningScene';
import { InputSystem } from './systems/InputSystem';
import { AudioSystem } from './systems/AudioSystem';
import { fresh,readSave,writeSave } from './systems/SaveSystem';
import { GameUI } from './ui/GameUI';
import { endings } from './data';
import type { GameContext } from './GameContext';

export function mountGame(root:HTMLElement){
 root.classList.add('forest-game');root.tabIndex=0;root.setAttribute('aria-label','Mais Trilha — A Floresta Corrompida');
 const canvas=document.createElement('div');canvas.className='forest-canvas';root.append(canvas);
 const input=new InputSystem(root),audio=new AudioSystem(),ui=new GameUI(root,input);
 const toolbar=document.createElement('div');toolbar.className='forest-toolbar';
 const pause=document.createElement('button');pause.textContent='Pausar';
 const full=document.createElement('button');full.textContent='Tela cheia';full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen();}catch{ui.message('Tela cheia indisponível neste navegador. Use o celular na horizontal.');}};
 const home=document.createElement('a');home.href='/';home.textContent='Voltar ao site';const help=document.createElement('span');help.textContent='A/D · Espaço · Shift · S · E · Esc';toolbar.append(pause,full,home,help);root.append(toolbar);
 let game:Phaser.Game;let disposed=false;
 const ctx:GameContext={save:readSave()||fresh(),input,audio,ui,menu:()=>menu(),pause:()=>pauseGame(),finish:()=>finish(),checkpoint:()=>{if(!writeSave(ctx.save))ui.message('Não foi possível salvar neste navegador.');audio.tone('checkpoint');}};
 if(['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).has('gameQA')){
  const report=document.createElement('pre');report.className='forest-qa';report.style.cssText='color:#ddd;background:#13252e;padding:12px;max-height:160px;overflow:auto;white-space:pre-wrap';root.append(report);
  ctx.qa={running:false,report:text=>{report.textContent+=text+'\n';report.scrollTop=report.scrollHeight;}};
  ctx.checkpoint=()=>{ctx.qa?.report(`Checkpoint ${ctx.save.level+1} x=${Math.round(ctx.save.x)}`);};
  const qa=document.createElement('button');qa.textContent='QA: percorrer 18 cenas';qa.onclick=()=>{ctx.qa!.running=true;void start(true);};toolbar.append(qa);
  const step=document.createElement('button');step.textContent='QA: simular 10 segundos';step.onclick=()=>{
   game.loop.stop();
   for(let i=0;i<600;i++){game.loop.time+=1000/60;game.headlessStep(game.loop.time,1000/60);}
   game.step(game.loop.time,0);
   ctx.qa?.report('10 segundos simulados com passos de 1/60 s');
  };toolbar.append(step);
 }
 const settings=(back:()=>void)=>ui.settings(ctx.save.settings,()=>{audio.volume(ctx.save.settings.volume);writeSave(ctx.save);},back);
 const start=async(reset:boolean)=>{
  if(reset){const settings=ctx.save.settings;ctx.save=fresh();ctx.save.settings=settings;}
  try{await audio.start(ctx.save.settings.volume);}catch{ui.message('Áudio indisponível; a aventura pode continuar.');}
  if(disposed)return;
  input.clear();game.scene.stop('opening');game.scene.stop('trail');game.scene.start('trail',{context:ctx});
 };
 const menu=()=>{
  input.clear();audio.pause();if(game){game.scene.stop('trail');if(!game.scene.isActive('opening'))game.scene.start('opening');}
  const buttons:[string,()=>void][]=[];
  if(ctx.qa)buttons.push(['QA: percorrer 18 cenas',()=>{ctx.qa!.running=true;void start(true);}]);
  if(readSave())buttons.push(['Continuar',()=>{ctx.save=readSave()||ctx.save;void start(false);}]);
  buttons.push(['Novo jogo',()=>void start(true)],['Configurações e controles',()=>settings(menu)],['Créditos',()=>ui.panel('Pelas trilhas, juntos.','Personagens e direção visual: referências fornecidas por Mais Trilha Menos Estresse.\nAnimação articulada procedural, ambientes e áudio sintetizado para esta experiência.',[['Voltar',menu]])]);
  ui.panel('A Floresta Corrompida','A cidade parou. A mata continuou.\nDezoito travessias para descobrir quem ainda pode ser salvo.',buttons);
 };
 const pauseGame=()=>{
  if(!game.scene.isActive('trail'))return;
  game.scene.pause('trail');input.clear();audio.pause();
  const resume=()=>{ui.play();audio.resume();game.scene.resume('trail');};
  const paused=()=>ui.panel('Respire. A trilha espera.','Seu último checkpoint está salvo neste navegador.',[['Continuar',resume],['Reiniciar checkpoint',()=>void start(false)],['Configurações',()=>settings(paused)],['Voltar ao menu',menu]]);
  paused();
 };
 const finish=()=>{game.scene.stop('trail');audio.tone('checkpoint');if(!ctx.qa)writeSave(ctx.save);ctx.qa?.report('PASS: 18 cenas e final '+ctx.save.ending);ui.panel('Mais trilha. Menos estresse.',endings[ctx.save.ending]||endings.machine,[['Voltar ao início',menu],['Nova jornada',()=>void start(true)]]);};
 pause.onclick=pauseGame;
 ui.panel('Preparando a travessia…','Carregando ambiente e animações.',[]);
 try {
  game=new Phaser.Game({type:Phaser.WEBGL,parent:canvas,width:960,height:540,backgroundColor:'#06121b',antialias:true,powerPreference:'high-performance',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},physics:{default:'arcade',arcade:{gravity:{x:0,y:1050},debug:false}},scene:[OpeningScene,TrailScene],audio:{noAudio:true},callbacks:{postBoot:()=>{if(!disposed)menu();}}});
 } catch {
  ui.panel('Não foi possível iniciar o WebGL.','Ative a aceleração gráfica do navegador e recarregue a página.',[['Tentar novamente',()=>location.reload()]]);
 }
 return ()=>{disposed=true;input.destroy();audio.destroy();ui.destroy();game?.destroy(true);toolbar.remove();canvas.remove();};
}
