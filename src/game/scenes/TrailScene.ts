import * as Phaser from 'phaser';
import { levels, type Action, type Role, type Task } from '../data';
import { buildAtlases } from '../characters/atlas';
import { Atmosphere } from '../systems/Atmosphere';
import type { GameContext } from '../GameContext';
import { AtmosphericPipeline } from '../shaders/AtmosphericPipeline';

type Prop = {task:Task; visual:Phaser.GameObjects.Container;done:boolean};
type Enemy = {sprite:Phaser.Physics.Arcade.Sprite;mode:'patrol'|'observe'|'chase'|'retreat';home:number};
export class TrailScene extends Phaser.Scene {
 private ctx!:GameContext;private level=levels[0];private player!:Phaser.Physics.Arcade.Sprite;
 private platforms!:Phaser.Physics.Arcade.StaticGroup;private gate!:Phaser.Physics.Arcade.Sprite;
 private props:Prop[]=[];private enemies:Enemy[]=[];private friends:Phaser.GameObjects.Sprite[]=[];
 private atmosphere!:Atmosphere;private state:Action='IDLE';private facing=1;private energy=1;private runTime=0;private grounded=false;
 private invulnerable=0;private health=3;private stateUntil=0;private nextStep=0;private transition=false;private active=true;private checkpointX=100;
 private crate!:Phaser.Physics.Arcade.Sprite;private witch?:Phaser.GameObjects.Sprite;private attackAt=0;private rootWarning?:Phaser.GameObjects.Rectangle;
 private bridges:Phaser.Physics.Arcade.Sprite[]=[];private bridgeTriggered=new Set<number>();private elevators:Phaser.Physics.Arcade.Sprite[]=[];
 private ladderXs:number[]=[];private subtitleUntil=0;private hint='';private particlesAt=0;
 constructor(){super('trail');}
 init(data:{context:GameContext}){this.ctx=data.context;this.level=levels[this.ctx.save.level];this.props=[];this.enemies=[];this.friends=[];this.bridges=[];this.bridgeTriggered=new Set();this.elevators=[];this.ladderXs=[];this.state='IDLE';this.energy=1;this.runTime=0;this.transition=false;this.active=true;this.stateUntil=0;this.invulnerable=0;this.attackAt=0;this.witch=undefined;this.checkpointX=this.ctx.save.x;}
 preload(){const n=String(this.level.background).padStart(2,'0');if(!this.textures.exists(`bg-${n}`))this.load.image(`bg-${n}`,`/game2d/optimized/scene-${n}.webp`);}
 create(){
  buildAtlases(this);const n=String(this.level.background).padStart(2,'0');
  this.add.image(0,0,`bg-${n}`).setOrigin(0).setDisplaySize(1475,540).setScrollFactor(.28).setDepth(-25).setAlpha(.95);
  this.atmosphere=new Atmosphere(this,this.level);
  this.physics.world.setBounds(0,0,2500,760);
  this.cameras.main.setBounds(0,0,2500,540);this.cameras.main.fadeIn(700,3,10,15);
  if(this.ctx.save.settings.quality!=='low'){
   this.cameras.main.setPostPipeline(AtmosphericPipeline);
   const pipeline=this.cameras.main.getPostPipeline(AtmosphericPipeline) as AtmosphericPipeline;
   pipeline.water=this.level.water?1:0;pipeline.corruption=this.ctx.save.level>=14&&this.ctx.save.level<17?1:0;
   pipeline.ending=this.ctx.save.level===17&&this.ctx.save.ending!=='leave'?1:0;
  }
  this.platforms=this.physics.add.staticGroup();
  const gaps=this.level.bridge?[[850,990],[1140,1280]]:this.level.climb?[[1070,1180]]:[[1040,1150]];
  let edge=0;for(const [a,b] of gaps){this.platform(edge,500,a-edge,70);edge=b;}this.platform(edge,500,2500-edge,70);
  this.platform(450,460,100,40);
  if(this.ctx.save.level===0){this.platform(690,385,210,54);this.add.text(695,335,'↓  Agache para passar',{fontSize:'14px',color:'#abbdbb'});}
  if(this.level.bridge){for(const x of [780,990,1280])this.bridges.push(this.platform(x,472,145,20));}
  if(this.level.climb){this.platform(740,350,300,22);this.platform(1460,350,560,22);this.ladder(760);this.ladder(1510);const lift=this.physics.add.sprite(1250,455,'pixel').setDisplaySize(150,15).setImmovable(true).setTint(0x566565);(lift.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);this.elevators.push(lift);this.tweens.add({targets:lift,y:330,duration:3200,yoyo:true,repeat:-1,ease:'Sine.inOut'});}
  this.crate=this.physics.add.sprite(360,450,'pixel').setDisplaySize(45,45).setTint(0x586056).setDragX(800).setCollideWorldBounds(true);this.physics.add.collider(this.crate,this.platforms);
  this.player=this.physics.add.sprite(Math.max(70,Math.min(this.ctx.save.x,2350)),415,'actor-nivea','IDLE-1-0').setDepth(10);
  this.player.setBodySize(24,83).setOffset(36,35).setMaxVelocity(410,800).setDragX(1100).setCollideWorldBounds(true);
  this.health=3;this.physics.add.collider(this.player,this.platforms,undefined,()=>this.state!=='CLIMB');this.physics.add.collider(this.player,this.crate);
  for(const lift of this.elevators)this.physics.add.collider(this.player,lift);
  this.gate=this.physics.add.sprite(2310,430,'pixel').setDisplaySize(24,140).setTint(0x56646a).setImmovable(true);(this.gate.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);this.physics.add.collider(this.player,this.gate);
  this.add.text(2240,320,'SAÍDA  →',{fontSize:'14px',color:'#afbcb7'});
  for(const task of this.level.tasks)this.makeProp(task);
  if(this.level.chase || this.level.stealth){for(const x of this.level.stealth?[1600]:[150,1430]){const s=this.physics.add.sprite(x,450,'actor-lobo','IDLE-1-0').setDepth(10).setBodySize(65,36).setOffset(17,82).setCollideWorldBounds(true);this.physics.add.collider(s,this.platforms);this.enemies.push({sprite:s,mode:'patrol',home:x});}}
  for(const role of this.ctx.save.party)this.addFriend(role);
  if(this.level.stealth){this.witch=this.add.sprite(1840,427,'actor-lobo','IDLE-1-0').setScale(1.25).setDepth(9);this.witch.play('lobo-BREATHE--1');}
  if(this.ctx.save.level===7){const bus=this.add.graphics().setDepth(1);bus.fillStyle(0x263738);bus.fillRoundedRect(800,353,360,142,12);bus.fillStyle(0x080f15);for(let i=0;i<6;i++)bus.fillRect(820+i*51,370,39,44);bus.fillStyle(0x080b0d);bus.fillCircle(855,490,23);bus.fillCircle(1100,490,23);}
  if(this.ctx.save.level===8){this.add.rectangle(1500,492,1850,3,0x768080);this.add.rectangle(800,477,120,18,0x586660);}
  if(this.ctx.save.level>=14){const machine=this.add.circle(1700,260,145,0x182b32).setStrokeStyle(12,0x547079);const turbine=this.add.star(1700,260,10,32,128,0x87a2a0,.45);this.tweens.add({targets:turbine,angle:360,duration:13000,repeat:-1});this.tweens.add({targets:machine,alpha:.5,duration:1100,yoyo:true,repeat:-1});}
  this.cameras.main.startFollow(this.player,true,.07,.08,0,90);
  this.subtitleUntil=this.game.loop.time+8000;this.hint=this.level.intro;this.ctx.ui.play();
  this.ctx.qa?.report(`Cena ${this.ctx.save.level+1}: iniciada`);
  this.events.once('shutdown',()=>{this.ctx.input.clear();});this.checkComplete();
 }
 private platform(x:number,y:number,w:number,h:number){const p=this.platforms.create(x+w/2,y+h/2,'pixel') as Phaser.Physics.Arcade.Sprite;p.setDisplaySize(w,h).setTint(0x233438).refreshBody();this.add.rectangle(x+w/2,y+2,w,3,0x65796f,.7).setDepth(2);return p;}
 private ladder(x:number){this.ladderXs.push(x);const g=this.add.graphics();g.lineStyle(3,0x657572);g.lineBetween(x-14,340,x-14,498);g.lineBetween(x+14,340,x+14,498);for(let y=345;y<499;y+=17)g.lineBetween(x-14,y,x+14,y);}
 private makeProp(task:Task){
  const y=this.level.climb&&task.x>1600?330:475;
  const c=this.add.container(task.x,y).setDepth(6);const rect=this.add.rectangle(0,-15,36,46,0x455a5c).setStrokeStyle(1,0x8c9e95);
  const light=this.add.circle(0,-44,3,0xde9a69);c.add([rect,light]);
  const arm=this.add.rectangle(0,-24,4,27,0xb5b9a4).setAngle(-35);c.add(arm);
  this.tweens.add({targets:light,alpha:.25,duration:700+task.x%400,yoyo:true,repeat:-1});
  if(task.role||task.kind==='wolf'){rect.setVisible(false);arm.setVisible(false);const role=task.role||'lobo';const s=this.add.sprite(0,-38,`actor-${role}`,`IDLE--1-0`);s.play(`${role}-BREATHE--1`);c.add(s);}
  if(task.kind==='cable'){const line=this.add.graphics();line.lineStyle(3,0x879080);line.lineBetween(0,-30,15,-135);c.add(line);this.tweens.add({targets:line,angle:5,duration:2200,yoyo:true,repeat:-1});}
  if(task.kind==='map'){rect.setDisplaySize(42,31).setFillStyle(0xd8c8a4);arm.setVisible(false);light.setFillStyle(0xff9b43).setRadius(5);}
  if(task.kind==='elixir'){rect.setDisplaySize(18,38).setFillStyle(0xd87821).setStrokeStyle(2,0xffd879);arm.setVisible(false);light.setFillStyle(0xffd071).setRadius(14).setAlpha(.65);this.tweens.add({targets:[rect,light],y:'-=8',alpha:{from:.55,to:1},duration:950,yoyo:true,repeat:-1,ease:'Sine.inOut'});}
  const id=`${this.ctx.save.level}:${task.id}`;const done=this.ctx.save.solved.includes(id);if(done)c.setAlpha(.35);this.props.push({task,visual:c,done});
 }
 private addFriend(role:Role){if(this.friends.some(s=>s.getData('role')===role))return;const s=this.add.sprite(this.player.x-70-this.friends.length*40,436,`actor-${role}`,`IDLE-1-0`).setDepth(9);s.setData('role',role);this.friends.push(s);}
 private checkComplete(){const complete=this.ctx.save.level===16?!!this.ctx.save.ending:this.props.every(p=>p.done);if(complete){this.gate.disableBody(true,false);this.gate.setAlpha(.18);}return complete;}
 private interact(prop:Prop){
  if(prop.done)return;const {task}=prop;
  if(task.requires?.some(id=>!this.ctx.save.solved.includes(`${this.ctx.save.level}:${id}`))){this.hint='O circuito não responde. Termine a etapa anterior.';this.subtitleUntil=this.time.now+2500;return;}
  prop.done=true;this.ctx.save.solved.push(`${this.ctx.save.level}:${task.id}`);prop.visual.setAlpha(.4);
  this.state=task.kind==='door'?'DOOR':task.kind==='cable'?'CABLE':'INTERACT';this.stateUntil=this.time.now+900;this.ctx.audio.tone(task.kind==='door'?'door':'lever');
  this.tweens.add({targets:prop.visual,angle:task.kind==='lever'?20:0,y:prop.visual.y-(task.kind==='door'?55:0),duration:800});
  if(task.role){const list:Role[]=task.role==='mulher'?['mulher','homem']:[task.role];for(const role of list){if(!this.ctx.save.party.includes(role))this.ctx.save.party.push(role);this.addFriend(role);}}
  if(task.kind==='memory'){this.cameras.main.flash(1700,180,208,192);this.witch?.play('bruxa-CHECKPOINT--1');this.hint='Antes da máquina, ela protegia a vida que agora a aprisiona.';this.subtitleUntil=this.time.now+6000;}
  if(task.kind==='choice'){this.ctx.save.ending=task.value||'machine';this.cameras.main.flash(700,task.value==='leave'?120:190,180,180);}
  if(task.kind==='elixir'){this.ctx.save.ending='elixir-found';this.cameras.main.zoomTo(1.22,900,'Sine.easeInOut');this.cameras.main.flash(900,255,167,55);this.cameras.main.shake(550,.004);this.hint='Elixir encontrado! Volte para a saída à esquerda.';this.subtitleUntil=this.time.now+7000;this.ctx.audio.tone('checkpoint');this.time.delayedCall(1200,()=>this.cameras.main.zoomTo(1,800));}
  this.ctx.save.x=Math.min(task.x+40,2250);this.checkpointX=this.ctx.save.x;this.ctx.checkpoint();this.atmosphere.burst(task.x,prop.visual.y-40,0xc6e8df);this.checkComplete();
 }
 update(time:number,delta:number){
  if(!this.player)return;const input=this.ctx.input;if(this.ctx.qa?.running)this.autoPlay();if(input.take('pause')){this.ctx.pause();return;}
  this.atmosphere.update(time,this.ctx.save.settings.quality,!!this.level.boss||this.level.stealth===true);
  if(!this.active||this.transition)return;
  const dt=Math.min(delta/1000,.04),body=this.player.body as Phaser.Physics.Arcade.Body;
  if(this.player.y>670){this.die();return;}
  const axis=input.axis || (Number(input.held.has('right'))-Number(input.held.has('left')));
  const crouch=input.held.has('crouch');const wasGrounded=this.grounded;this.grounded=body.blocked.down||body.touching.down;
  const ladder=this.ladderXs.some(x=>Math.abs(this.player.x-x)<26)&&((input.held.has('up')||crouch)||this.state==='CLIMB');
  const wet=!!this.level.water&&this.player.x>860&&this.player.x<1550&&!this.props.some(p=>p.task.kind==='pump'&&p.done);
  const locked=time<this.stateUntil;
  let jump=input.take('jump');if(locked)jump=false;
  body.setAllowGravity(!ladder);
  if(ladder){body.setVelocityY(input.held.has('up')?-145:crouch?145:0);body.setVelocityX(axis*100);this.state='CLIMB';}
  else if(!locked){
   this.runTime=input.held.has('run')&&Math.abs(axis)>.1?this.runTime+dt:0;
   const sprint=this.runTime>1.2&&this.energy>.05;const run=input.held.has('run')&&this.energy>.05;
   this.energy=Phaser.Math.Clamp(this.energy+(sprint?-.22:.14)*dt,0,1);
   const speed=crouch?80:wet?110:sprint?350:run?245:145;
   this.player.setAccelerationX(axis*1250);this.player.setMaxVelocity(speed,800);
   if(!axis)this.player.setAccelerationX(0);
   this.state=wet?'SWIM':crouch?(axis?'CROUCH_WALK':'CROUCH'):sprint?'SPRINT':run?'RUN':axis?'WALK':'IDLE';
   if(jump&&this.grounded){body.setVelocityY(-420);this.ctx.audio.tone('step');}
   if(!input.held.has('jump')&&body.velocity.y< -180)body.setVelocityY(-180);
   if(!this.grounded)this.state=body.velocity.y<0?'JUMP':'FALL';
   if(!wasGrounded&&this.grounded){this.state='LAND';this.stateUntil=time+170;this.cameras.main.shake(90,.002);this.atmosphere.burst(this.player.x,this.player.y+52);}
  } else this.player.setAccelerationX(0).setVelocityX(0);
  // Keep feet stationary while the crouched collision shape shrinks.
  body.setSize(24,crouch?47:83,false);body.setOffset(36,crouch?71:35);
  if(axis)this.facing=axis<0?-1:1;
  if(input.held.has('interact')&&Math.abs(this.player.x-this.crate.x)<85&&axis){this.crate.setVelocityX(axis*100);this.state=axis===this.facing?'PUSH':'PULL';}
  const near=this.props.find(p=>!p.done&&Math.abs(p.task.x-this.player.x)<85&&Math.abs(p.visual.y-(this.player.y+45))<110);
  if(input.take('interact')&&near&&!locked)this.interact(near);
  if(this.ctx.save.level===1&&this.player.x>1660&&!this.props[0].done){this.props[0].done=true;this.ctx.save.solved.push('1:wolf');this.checkComplete();}
  this.player.play(`nivea-${this.state}-${this.facing}`,true);
  if(Math.abs(body.velocity.x)>60&&this.grounded&&time>this.nextStep){this.ctx.audio.tone(wet?'water':'step');this.nextStep=time+(this.state==='SPRINT'?160:290);}
  if(Math.abs(body.velocity.x)>210&&time>this.particlesAt){this.atmosphere.burst(this.player.x,this.player.y+52,wet?0xa6c5cc:0x899589);this.particlesAt=time+180;}
  for(let i=0;i<this.friends.length;i++){const s=this.friends[i],target=this.player.x-this.facing*(75+i*45);const dx=target-s.x;s.x+=Phaser.Math.Clamp(dx,-180*dt,180*dt);s.y=Phaser.Math.Linear(s.y,this.player.y,.05);const role=s.getData('role') as Role;s.play(`${role}-${Math.abs(dx)>25?'WALK':'IDLE'}-${this.facing}`,true);}
  this.updateEnemies(time,dt,crouch);
  for(let i=0;i<this.bridges.length;i++){const b=this.bridges[i];if(Math.abs(this.player.x-b.x)<80&&!this.bridgeTriggered.has(i)){this.bridgeTriggered.add(i);this.cameras.main.shake(350,.004);this.time.delayedCall(600,()=>{b.disableBody();this.tweens.add({targets:b,y:760,angle:30,duration:700});});}}
  if(this.level.boss)this.updateBoss(time);
  if(this.player.x>1200&&this.checkpointX<1100&&!this.level.bridge){this.checkpointX=1200;this.ctx.save.x=1200;this.ctx.checkpoint();}
  const complete=this.checkComplete();
  if(this.ctx.save.level===levels.length-1&&complete&&this.player.x<82){this.ctx.finish();return;}
  if(this.ctx.save.level<levels.length-1&&this.player.x>2380&&complete)this.next();
  const objective=this.level.tasks.find(task=>!this.props.find(p=>p.task===task)?.done)?.label;
  const message=near?`[ E ]  ${near.task.label}`:time<this.subtitleUntil&&this.ctx.save.settings.subtitles?`${this.ctx.save.level+1} · ${this.level.title}\n${this.hint}`:this.energy<.95?`Fôlego ${Math.round(this.energy*100)}%`:objective?`◇ ${objective}`:'→ Siga para a saída';
  this.ctx.ui.message(message);
 }
 private updateEnemies(time:number,dt:number,crouch:boolean){
  for(const enemy of this.enemies){const s=enemy.sprite,dx=this.player.x-s.x;const protectedByLight=this.props.some(p=>p.done&&p.task.kind==='generator'&&Math.abs(this.player.x-p.task.x)<250);
   enemy.mode=protectedByLight?'retreat':Math.abs(dx)<540&&!(this.level.stealth&&crouch)?'chase':Math.abs(dx)<650?'observe':'patrol';
   const vx=enemy.mode==='chase'?Math.sign(dx)*205:enemy.mode==='retreat'?-Math.sign(dx)*130:enemy.mode==='patrol'?Math.sin(time*.0007+enemy.home)*40:0;
   s.setVelocityX(vx);s.play(`lobo-${Math.abs(vx)>100?'RUN':Math.abs(vx)>10?'WALK':'IDLE'}-${vx<0?-1:1}`,true);
   const b=s.body as Phaser.Physics.Arcade.Body;if((b.blocked.left||b.blocked.right||(s.x>950&&s.x<1160))&&b.blocked.down)b.setVelocityY(-400);
   if(s.y>700){s.setPosition(enemy.home,420);s.setVelocityY(0);}
   if(Math.abs(dx)<45&&Math.abs(this.player.y-s.y)<55&&time>this.invulnerable){this.ctx.audio.tone('wolf');this.hurt(time);}
   void dt;
  }
 }
 private updateBoss(time:number){
  if(!this.witch)return;
  this.witch.x=1860+Math.sin(time*.0008)*180;this.witch.play(`bruxa-${time%3800<1100?'INTERACT':'WALK'}--1`,true);
  if(time>this.attackAt){this.attackAt=time+3800;const x=this.player.x;const warning=this.add.rectangle(x,496,90,6,0xe09663,.8);this.rootWarning=warning;
   this.time.delayedCall(1150,()=>{if(!this.active)return;warning.setSize(55,150).setY(425).setFillStyle(0x704b42);this.cameras.main.shake(150,.003);if(Math.abs(this.player.x-x)<50&&this.player.y>310)this.hurt(this.time.now);this.time.delayedCall(700,()=>warning.destroy());});}
 }
 private hurt(time:number){this.invulnerable=time+1800;this.state='HURT';this.stateUntil=time+450;this.ctx.audio.tone('hurt');this.player.setTint(0xe1a389);this.time.delayedCall(500,()=>this.player.clearTint());this.health--;this.hint=`Perigo! ${this.health} chances restantes. Procure a luz.`;this.subtitleUntil=time+2000;if(this.health<=0)this.die();}
 private die(){if(!this.active)return;this.active=false;this.ctx.qa?.report(`FALHA cena ${this.ctx.save.level+1}, x=${Math.round(this.player.x)}, y=${Math.round(this.player.y)}`);this.player.setVelocity(0,0).play(`nivea-DEAD-${this.facing}`);this.ctx.audio.tone('hurt');this.time.delayedCall(900,()=>{this.physics.pause();this.ctx.ui.panel('A trilha ainda espera.','Retome do último checkpoint.',[['Reiniciar checkpoint',()=>this.scene.restart({context:this.ctx})],['Voltar ao menu',this.ctx.menu]]);});}
 private autoPlay(){
  const input=this.ctx.input,body=this.player.body as Phaser.Physics.Arcade.Body,x=this.player.x;
  const target=this.props.find(p=>!p.done);const near=target&&Math.abs(x-target.task.x)<65;
  input.set('right',!near);input.set('run',true);input.set('crouch',this.ctx.save.level===0&&x>650&&x<930);
  input.set('interact',!!near&&Math.floor(this.time.now/200)%2===0);
  const onLadder=this.level.climb&&x>1455&&x<1540&&this.player.y>285;
  if(onLadder){input.set('right',false);input.set('up',true);}else input.set('up',false);
  const danger=this.level.bridge?(x>815&&x<860)||(x>1090&&x<1150):x>970&&x<1040;
  if(body.blocked.down&&(body.blocked.right||danger||(x>285&&x<325))){input.set('jump',false);input.set('jump',true);}else if(body.velocity.y>=0)input.set('jump',false);
  if(this.level.boss&&this.time.now%3800>700&&this.time.now%3800<1400&&body.blocked.down){input.set('jump',false);input.set('jump',true);}
 }
 private next(){this.transition=true;this.ctx.input.clear();this.cameras.main.fadeOut(650,4,12,18);this.time.delayedCall(700,()=>{if(this.ctx.save.level>=levels.length-1){this.ctx.finish();return;}this.ctx.save.level++;this.ctx.save.x=100;this.ctx.checkpoint();this.scene.restart({context:this.ctx});});}
}
