import * as Phaser from 'phaser';
import {TrailScene} from './scenes/TrailScene';
import {OpeningScene} from './scenes/OpeningScene';
import {InputSystem} from './systems/InputSystem';
import {AudioSystem} from './systems/AudioSystem';
import {fresh,readSave,writeSave} from './systems/SaveSystem';
import {GameUI} from './ui/GameUI';
import {victoryText} from './data';
import type {GameContext} from './GameContext';

type WinResponse={coupon?:string;discountPercent?:number;validUntil?:string;error?:string};

export function mountGame(root:HTMLElement){
 root.classList.add('forest-game','elixir-game');root.tabIndex=0;root.setAttribute('aria-label','Nívea em Busca do Elixir — A Cerveja Sagrada');
 const canvas=document.createElement('div');canvas.className='forest-canvas';root.append(canvas);
 const input=new InputSystem(root),audio=new AudioSystem(),ui=new GameUI(root,input);
 const toolbar=document.createElement('div');toolbar.className='forest-toolbar';
 const pause=document.createElement('button');pause.textContent='Pausar';
 const full=document.createElement('button');full.textContent='Tela cheia';full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}catch{ui.message('Tela cheia indisponível. Use o celular na horizontal.')}};
 const home=document.createElement('a');home.href='/';home.textContent='Voltar ao site';const restart=document.createElement('button');restart.textContent='Reiniciar';const help=document.createElement('span');help.textContent='A/D · Espaço · Shift · E · F · R · Esc';toolbar.append(pause,restart,full,home,help);root.append(toolbar);
 let game:Phaser.Game;let disposed=false;
 const ctx:GameContext={save:readSave()||fresh(),input,audio,ui,menu:()=>menu(),pause:()=>pauseGame(),finish:()=>void finish(),checkpoint:()=>{if(!writeSave(ctx.save))ui.message('Não foi possível salvar neste navegador.');audio.tone('checkpoint')}};
 const fetchNonce=async()=>{try{const response=await fetch(`/api/game/win?sessionId=${encodeURIComponent(ctx.save.sessionId)}`,{cache:'no-store'});const data=await response.json() as {nonce?:string};if(data.nonce)ctx.save.nonce=data.nonce}catch{/* O jogo continua; o prêmio pode ser tentado novamente. */}};
 const settings=(back:()=>void)=>ui.settings(ctx.save.settings,()=>{audio.volume(ctx.save.settings.volume);writeSave(ctx.save)},back);
 const start=async(reset:boolean)=>{
  if(!document.fullscreenElement){void root.requestFullscreen().then(()=>{const orientation=screen.orientation as ScreenOrientation&{lock?:(value:'landscape')=>Promise<void>};return orientation.lock?.('landscape')}).catch(()=>{/* O layout continua ocupando toda a janela quando a API não está disponível. */})}
  if(reset){const settings=ctx.save.settings;ctx.save=fresh();ctx.save.settings=settings;await fetchNonce()}
  else if(!ctx.save.nonce)await fetchNonce();
  try{await audio.start(ctx.save.settings.volume)}catch{ui.message('Áudio indisponível; a aventura pode continuar.')}
  if(disposed)return;input.clear();game.scene.stop('opening');game.scene.stop('trail');game.scene.start('trail',{context:ctx});
 };
 const tutorial=(back:()=>void)=>ui.panel('Como jogar','PC: A/D ou setas para andar · Espaço para pular · Shift para correr · E para interagir · F para usar a faca · R para usar a corda ou laçar um lobo · Esc para pausar.\n\nCelular: use os botões na parte inferior. Procure o mapa, ligue a estação, evite ou contenha os lobos, colete o elixir e volte para a saída.',[['Entendi',back]]);
 const menu=()=>{
  input.clear();audio.pause();if(game){game.scene.stop('trail');if(!game.scene.isActive('opening'))game.scene.start('opening')}
  const buttons:[string,()=>void][]=[];if(readSave())buttons.push(['Continuar aventura',()=>{ctx.save=readSave()||ctx.save;void start(false)}]);
  buttons.push(['Começar aventura',()=>void start(true)],['Como jogar',()=>tutorial(menu)],['Áudio e configurações',()=>settings(menu)]);
  ui.panel('Nívea em Busca do Elixir','A Cerveja Sagrada\n\nUma luz âmbar atravessa a floresta. Encontre o mapa, atravesse a estação abandonada e volte com o lendário Elixir da Trilha.',buttons);
 };
 const pauseGame=()=>{if(!game.scene.isActive('trail'))return;game.scene.pause('trail');input.clear();audio.pause();const resume=()=>{ui.play();audio.resume();game.scene.resume('trail')};const paused=()=>ui.panel('A floresta espera.','Sua aventura está segura no último checkpoint.',[['Continuar',resume],['Reiniciar checkpoint',()=>void start(false)],['Configurações',()=>settings(paused)],['Voltar ao menu',menu]]);paused()};
 const claim=async(button:HTMLButtonElement)=>{button.disabled=true;button.textContent='Validando conquista…';try{const elapsed=Math.max(1,Math.round((Date.now()-ctx.save.startedAt)/1000));const response=await fetch('/api/game/win',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessionId:ctx.save.sessionId,time:elapsed,nonce:ctx.save.nonce,result:'elixir-returned'})});const data=await response.json() as WinResponse;if(!response.ok||!data.coupon)throw new Error(data.error||'Não foi possível liberar o desconto.');ui.reward(data.coupon,data.discountPercent||10,data.validUntil||'',menu)}catch(error){button.disabled=false;button.textContent='Tentar liberar novamente';ui.message(error instanceof Error?error.message:'Falha de conexão. Sua vitória continua salva.') }};
 const finish=async()=>{game.scene.stop('trail');audio.tone('checkpoint');ctx.save.ending='victory';writeSave(ctx.save);ui.cutscene(['Eu sabia que essa trilha guardava uma boa história.','À coragem, aos encontros e aos próximos passos.','Essa é por vocês. Mais trilha, menos estresse.'],()=>ui.panel('Você encontrou a Cerveja Sagrada!',victoryText,[['Resgatar desconto',()=>{const button=ui.overlay.querySelector('button') as HTMLButtonElement;void claim(button)}],['Conhecer as trilhas',()=>window.open('/agenda','_self')],['Jogar novamente',()=>void start(true)]]))};
 pause.onclick=pauseGame;restart.onclick=()=>void start(true);ui.panel('Preparando a aventura…','Carregando floresta, névoa e trilhas.',[]);
 const requestFullscreen=()=>{if(document.fullscreenElement)return;void root.requestFullscreen().then(()=>{const orientation=screen.orientation as ScreenOrientation&{lock?:(value:'landscape')=>Promise<void>};return orientation.lock?.('landscape')}).catch(()=>{/* Fullscreen nativo depende da permissão do navegador. */})};root.addEventListener('pointerdown',requestFullscreen,{once:true,capture:true});root.addEventListener('keydown',requestFullscreen,{once:true,capture:true});
 try{game=new Phaser.Game({type:Phaser.AUTO,parent:canvas,width:960,height:540,backgroundColor:'#06121b',antialias:true,powerPreference:'high-performance',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},physics:{default:'arcade',arcade:{gravity:{x:0,y:1050},debug:false}},scene:[OpeningScene,TrailScene],audio:{noAudio:true},callbacks:{postBoot:()=>{if(!disposed)menu()}}})}catch{ui.panel('Não foi possível iniciar o jogo.','Ative a aceleração gráfica e recarregue a página.',[['Tentar novamente',()=>location.reload()]])}
 return()=>{disposed=true;root.removeEventListener('pointerdown',requestFullscreen,true);root.removeEventListener('keydown',requestFullscreen,true);input.destroy();audio.destroy();ui.destroy();game?.destroy(true);toolbar.remove();canvas.remove()};
}
