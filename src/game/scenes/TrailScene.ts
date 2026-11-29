import * as Phaser from 'phaser';
import { levels, type Action, type Role, type Task } from '../data';
import { buildAtlases } from '../characters/atlas';
import { Atmosphere } from '../systems/Atmosphere';
import type { GameContext } from '../GameContext';
import { AtmosphericPipeline } from '../shaders/AtmosphericPipeline';
import {buildNiveaAnimations,preloadNiveaSprites} from '../characters/niveaSprites';

type Prop = {task:Task; visual:Phaser.GameObjects.Container;done:boolean};
type Enemy = {sprite:Phaser.Physics.Arcade.Sprite;mode:'patrol'|'sniff'|'warn'|'chase'|'attack'|'retreat';home:number;direction:number;pauseUntil:number;lastSeen:number;attackReady:number;attackDirection:number;retreatUntil:number};
export class TrailScene extends Phaser.Scene {
 private ctx!:GameContext;private level=levels[0];private player!:Phaser.Physics.Arcade.Sprite;
 private platforms!:Phaser.Physics.Arcade.StaticGroup;private gate!:Phaser.Physics.Arcade.Sprite;
 private props:Prop[]=[];private enemies:Enemy[]=[];private friends:Phaser.GameObjects.Sprite[]=[];
 private atmosphere!:Atmosphere;private state:Action='IDLE';private facing=1;private energy=1;private runTime=0;private grounded=false;
 private invulnerable=0;private health=3;private stateUntil=0;private nextStep=0;private transition=false;private active=true;private checkpointX=100;
 private crate?:Phaser.Physics.Arcade.Sprite;private witch?:Phaser.GameObjects.Sprite;private attackAt=0;private rootWarning?:Phaser.GameObjects.Rectangle;
 private bridges:Phaser.Physics.Arcade.Sprite[]=[];private bridgeTriggered=new Set<number>();private elevators:Phaser.Physics.Arcade.Sprite[]=[];
 private ladderXs:number[]=[];private subtitleUntil=0;private hint='';private particlesAt=0;
 private wolvesHowled=false;
 private lastGroundedAt=0;private jumpBufferedUntil=0;private knockbackUntil=0;
 private abilitySprite?:Phaser.GameObjects.Sprite;
 private ropeBelt?:Phaser.GameObjects.Sprite;private ropeActiveX=0;private ropeAnchors:number[]=[];private witchHealth=4;
 constructor(){super('trail');}
 init(data:{context:GameContext}){this.ctx=data.context;this.level=levels[this.ctx.save.level];this.props=[];this.enemies=[];this.friends=[];this.bridges=[];this.bridgeTriggered=new Set();this.elevators=[];this.ladderXs=[];this.ropeAnchors=[];this.ropeActiveX=0;this.state='IDLE';this.energy=1;this.runTime=0;this.transition=false;this.active=true;this.stateUntil=0;this.invulnerable=0;this.attackAt=0;this.witch=undefined;this.witchHealth=4;this.abilitySprite=undefined;this.ropeBelt=undefined;this.crate=undefined;this.checkpointX=this.ctx.save.x;}
 preload(){const n=String(this.level.background).padStart(2,'0');if(!this.textures.exists(`bg-${n}`))this.load.image(`bg-${n}`,`/game2d/optimized/scene-${n}.webp`);if(!this.textures.exists('bg-forest-new'))this.load.image('bg-forest-new','/game/backgrounds/forest-cave-level-01.png');if(!this.textures.exists('bg-valley-far'))this.load.image('bg-valley-far','/game/backgrounds/mountain-valley-far.webp');if(!this.textures.exists('bg-forest-mid'))this.load.image('bg-forest-mid','/game/backgrounds/forest-rail-mid.webp');preloadNiveaSprites(this);if(!this.textures.exists('environment-atlas'))this.load.spritesheet('environment-atlas','/game/environment/forest-industrial-atlas.png',{frameWidth:128,frameHeight:128,endFrame:11});if(!this.textures.exists('wolf-real'))this.load.spritesheet('wolf-real','/game/sprites/wolf/corrupted-wolf.png',{frameWidth:128,frameHeight:128,endFrame:11});for(const [key,file] of [['ability-knife','nivea-knife-atlas.png'],['ability-rope','nivea-rope-swing-atlas.png'],['ability-lasso','nivea-lasso-wolf-atlas.png']] as const)if(!this.textures.exists(key))this.load.spritesheet(key,`/game/generated/${file}`,{frameWidth:362,frameHeight:362,endFrame:11});for(const [key,file] of [['nivea-rope-climb','/game/sprites/nivea/Nívea escalando com corda.png'],['rope-items','/game/sprites/nivea/ITENS/CORDA.png'],['witch-walk','/game/sprites/BRUXA/Folha de sprites 4x3 da bruxa corrompida-1.png'],['witch-cast','/game/sprites/BRUXA/Bruxa corrompida_ ataques e feitiços-2.png'],['witch-fly','/game/sprites/BRUXA/Bruxa corrompida em voo sombrio-3.png']] as const)if(!this.textures.exists(key))this.load.spritesheet(key,file,{frameWidth:362,frameHeight:362,endFrame:11});}
 create(){
  buildAtlases(this);buildNiveaAnimations(this);this.buildWolfAnimations();this.buildAbilityAnimations();this.buildSpecialAnimations();const n=String(this.level.background).padStart(2,'0');
  if(this.ctx.save.level===0){this.add.image(1250,270,'bg-forest-new').setDisplaySize(2500,625).setScrollFactor(.08).setDepth(-30);this.add.rectangle(2200,270,600,540,0x010508,.48).setDepth(-10);}
  else{this.add.tileSprite(0,0,2500,540,'bg-valley-far').setOrigin(0).setScrollFactor(.06).setDepth(-30).setAlpha(1);this.add.tileSprite(0,0,2500,540,'bg-forest-mid').setOrigin(0).setScrollFactor(.18).setDepth(-27).setAlpha(.9).setTint(this.ctx.save.level===1?0x536063:0xd2d5c8);this.add.image(0,0,`bg-${n}`).setOrigin(0).setDisplaySize(1475,540).setScrollFactor(.34).setDepth(-24).setAlpha(.08);this.buildEnvironment();}
  this.atmosphere=new Atmosphere(this,this.level);
  this.physics.world.setBounds(0,0,2500,760);
  this.cameras.main.setBounds(0,0,2500,540);this.cameras.main.fadeIn(700,3,10,15);
  if(this.ctx.save.settings.quality!=='low'){
   this.cameras.main.setPostPipeline(AtmosphericPipeline);
   const pipeline=this.cameras.main.getPostPipeline(AtmosphericPipeline) as AtmosphericPipeline;
   pipeline.water=this.level.water?1:0;pipeline.corruption=this.level.boss?1:0;
   pipeline.ending=this.ctx.save.level===levels.length-1?1:0;
  }
  this.platforms=this.physics.add.staticGroup();
  if(this.ctx.save.level===0){this.platform(0,500,780,70);this.platform(820,350,390,34);this.platform(1260,500,1240,70);this.ropeAnchor(850,175,475);this.platform(1450,430,130,24);this.platform(1700,390,150,24);this.add.text(790,120,'PONTO DE CORDA  ↑',{fontSize:'12px',color:'#ffb066'}).setDepth(5);}
  else{const gaps=this.level.bridge?[[850,990],[1140,1280]]:this.level.climb?[[1070,1180]]:[[1040,1150]];let edge=0;for(const [a,b] of gaps){this.platform(edge,500,a-edge,70);edge=b;}this.platform(edge,500,2500-edge,70);this.platform(450,460,100,40);}
  if(this.level.bridge){for(const x of [780,990,1280])this.bridges.push(this.platform(x,472,145,20));}
  if(this.level.climb&&this.ctx.save.level!==0){this.platform(740,350,300,22);this.platform(1460,350,560,22);this.ladder(760);this.ropeAnchor(1510,170,475);}
  if(this.ctx.save.level===1){this.crate=this.physics.add.sprite(420,450,'pixel').setDisplaySize(54,54).setTint(0x4b514a).setDragX(1100).setCollideWorldBounds(true);this.physics.add.collider(this.crate,this.platforms);}
  this.player=this.physics.add.sprite(Math.max(70,Math.min(this.ctx.save.x,2350)),415,'nivea-real-idle',8).setDepth(10);
  this.player.setBodySize(25,82).setOffset(51,38).setMaxVelocity(410,800).setDragX(1100).setCollideWorldBounds(true);
  this.health=3;this.physics.add.collider(this.player,this.platforms,undefined,()=>this.state!=='CLIMB');if(this.crate)this.physics.add.collider(this.player,this.crate);
  for(const lift of this.elevators)this.physics.add.collider(this.player,lift);
  this.gate=this.physics.add.sprite(2310,430,'pixel').setDisplaySize(24,140).setTint(0x56646a).setImmovable(true);(this.gate.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);this.physics.add.collider(this.player,this.gate);
  this.add.text(2240,320,'SAÍDA  →',{fontSize:'14px',color:'#afbcb7'});
  for(const task of this.level.tasks)this.makeProp(task);
  if(this.level.chase || this.level.stealth){for(const x of this.level.stealth?[1600]:[310,1430]){const s=this.physics.add.sprite(x,445,'wolf-real',0).setDepth(10).setBodySize(70,40).setOffset(29,72).setCollideWorldBounds(true);this.physics.add.collider(s,this.platforms);this.enemies.push({sprite:s,mode:'patrol',home:x,direction:x<800?1:-1,pauseUntil:0,lastSeen:-9999,attackReady:0,attackDirection:1,retreatUntil:0});}}
  for(const role of this.ctx.save.party)this.addFriend(role);
  if(this.level.boss){this.witch=this.add.sprite(1860,350,'witch-walk',0).setDisplaySize(190,190).setDepth(12);this.witch.play('witch-walk-loop');}
  if(this.hasRope())this.createRopeBelt();
  this.cameras.main.startFollow(this.player,true,.07,.08,0,90);
  this.subtitleUntil=this.game.loop.time+8000;this.hint=this.level.intro;this.ctx.ui.play();
  this.ctx.qa?.report(`Cena ${this.ctx.save.level+1}: iniciada`);
  this.events.once('shutdown',()=>{this.ctx.input.clear();});this.checkComplete();
 }
 private buildWolfAnimations(){
  const clips:{key:string;frames:number[];rate:number}[]=[{key:'IDLE',frames:[0,1,2,3],rate:4},{key:'SNIFF',frames:[2,1,2,3],rate:5},{key:'WALK',frames:[4,5,6],rate:8},{key:'RUN',frames:[4,5,6,7],rate:13},{key:'WARN',frames:[8,10],rate:5},{key:'ATTACK',frames:[8,9],rate:11},{key:'RETREAT',frames:[11,7,6],rate:8}];
  for(const clip of clips)for(const direction of [-1,1]){const key=`wolf-real-${clip.key}-${direction}`;if(!this.anims.exists(key))this.anims.create({key,frames:clip.frames.map(frame=>({key:'wolf-real',frame})),frameRate:clip.rate,repeat:-1});}
 }
 private buildAbilityAnimations(){for(const [key,rate] of [['ability-knife',12],['ability-rope',10],['ability-lasso',10]] as const)if(!this.anims.exists(key))this.anims.create({key,frames:this.anims.generateFrameNumbers(key,{start:0,end:11}),frameRate:rate,repeat:0})}
 private buildSpecialAnimations(){for(const [key,rate,repeat] of [['nivea-rope-climb',8,-1],['witch-walk-loop',7,-1],['witch-cast-loop',9,0],['witch-fly-loop',10,-1]] as const){if(this.anims.exists(key))continue;const texture=key.startsWith('nivea')?'nivea-rope-climb':key.startsWith('witch-walk')?'witch-walk':key.startsWith('witch-cast')?'witch-cast':'witch-fly';this.anims.create({key,frames:this.anims.generateFrameNumbers(texture,{start:0,end:11}),frameRate:rate,repeat});}}
 private hasRope(){return this.ctx.save.solved.includes('0:rope')}
 private createRopeBelt(){if(this.ropeBelt)return;this.ropeBelt=this.add.sprite(this.player.x,this.player.y,'rope-items',0).setDisplaySize(34,34).setDepth(11).setAlpha(.92);}
 private ropeAnchor(x:number,top:number,bottom:number){this.ropeAnchors.push(x);const anchor=this.add.circle(x,top,9,0xff8a3d).setStrokeStyle(3,0xffd397).setDepth(5);this.tweens.add({targets:anchor,alpha:.35,scale:1.35,duration:850,yoyo:true,repeat:-1});const guide=this.add.line(0,0,x,top+12,x,bottom,0xd29b5a,.2).setOrigin(0).setDepth(4);guide.setLineWidth(3);}
 private startRopeClimb(x:number){if(!this.hasRope()){this.hint='Encontre a corda antes de tentar escalar.';this.subtitleUntil=this.time.now+2600;return}this.ropeActiveX=x;this.player.setX(x).setVelocity(0,0);this.hint='Corda presa. Use ↑ e ↓ para escalar.';this.subtitleUntil=this.time.now+3500;const line=this.add.line(0,0,x,165,x,505,0xe0a45e,.95).setOrigin(0).setDepth(8);line.setLineWidth(5);this.tweens.add({targets:line,alpha:.72,duration:700,yoyo:true,repeat:-1});}
 private useAbility(kind:'attack'|'rope'){
  if(this.abilitySprite)return;
  const body=this.player.body as Phaser.Physics.Arcade.Body,anchor=this.ropeAnchors.find(x=>Math.abs(x-this.player.x)<125);
  if(kind==='rope'&&anchor){this.startRopeClimb(anchor);return}
  if(kind==='rope'&&!this.hasRope()){this.hint='Você ainda não encontrou a corda.';this.subtitleUntil=this.time.now+2600;return}
  const nearest=this.enemies.filter(enemy=>enemy.sprite.active).sort((a,b)=>Math.abs(a.sprite.x-this.player.x)-Math.abs(b.sprite.x-this.player.x))[0],distance=nearest?Math.abs(nearest.sprite.x-this.player.x):Infinity,lasso=kind==='rope'&&distance<330,key=kind==='attack'?'ability-knife':lasso?'ability-lasso':'ability-rope';
  body.setVelocity(0).setAllowGravity(false);this.player.setVisible(false);if(lasso&&nearest)nearest.sprite.setVisible(false);
  const sprite=this.abilitySprite=this.add.sprite(this.player.x,this.player.y,key,0).setDepth(24).setDisplaySize(128,128).setFlipX(this.facing<0);sprite.play(key);this.ctx.audio.tone(kind==='attack'?'lever':'door');
  if(kind==='attack'&&nearest&&distance<175){nearest.mode='retreat';nearest.retreatUntil=this.time.now+1800;nearest.attackDirection=Math.sign(this.player.x-nearest.sprite.x)||1;nearest.sprite.setVelocityX(-nearest.attackDirection*280)}
  const witch=this.witch;
  if(kind==='attack'&&witch?.active&&this.witchHealth>0&&Phaser.Math.Distance.Between(this.player.x,this.player.y,witch.x,witch.y)<220){
   this.witchHealth--;witch.setFlipX(this.player.x<witch.x);witch.setTintFill(0xffffff);this.cameras.main.shake(140,.006);
   this.time.delayedCall(130,()=>{if(witch.active)witch.clearTint()});
   if(this.witchHealth<=0){
    this.hint='O feitiço foi quebrado. A passagem está livre.';this.subtitleUntil=this.time.now+5000;this.ctx.audio.tone('checkpoint');
    if(this.anims.exists('witch-fly-loop'))witch.play('witch-fly-loop');
    this.tweens.add({targets:witch,y:'-=150',alpha:0,angle:-12,duration:1350,ease:'Cubic.in',onComplete:()=>{if(this.witch===witch)this.witch=undefined;if(witch.active)witch.destroy();this.checkComplete()}});
   }else{this.hint=`A bruxa recua. ${this.witchHealth} golpes restantes.`;this.subtitleUntil=this.time.now+2200;}
  }
  sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE,()=>{if(lasso&&nearest){nearest.sprite.disableBody(true,true);this.hint='Lobo contido. O caminho está seguro.';this.subtitleUntil=this.time.now+3500}body.setAllowGravity(true);this.player.setVisible(true);sprite.destroy();this.abilitySprite=undefined});
 }
 private playPlayerAnimation(){if(this.ropeActiveX&&this.state==='CLIMB')this.player.play('nivea-rope-climb',true);else this.player.play(`nivea-${this.state}-${this.facing}`,true);this.player.setDisplaySize(128,128).setFlipX(this.facing<0);}
 private buildEnvironment(){
  const distant=[[180,350,0,1.7],[650,350,1,1.55],[1110,350,2,1.8],[1600,350,3,1.65],[2180,350,1,1.6]] as const;
  for(const [x,y,frame,scale] of distant)this.add.sprite(x,y,'environment-atlas',frame).setScale(scale).setScrollFactor(.15).setDepth(-18).setAlpha(.9).setTint(0x71817d);
  const rocks=[[420,465,4,.62],[890,470,5,.5],[1320,468,6,.58],[1980,468,7,.62]] as const;
  for(const [x,y,frame,scale] of rocks)this.add.sprite(x,y,'environment-atlas',frame).setScale(scale).setDepth(3).setAlpha(.9);
  if(this.ctx.save.level>0){const iron=[[540,430,8,.72],[1130,425,9,.7],[1740,430,10,.7],[2210,425,11,.74]] as const;for(const [x,y,frame,scale] of iron)this.add.sprite(x,y,'environment-atlas',frame).setScale(scale).setScrollFactor(.72).setDepth(-2).setAlpha(.76);}
  const foreground=[[-135,375,0,2.55],[920,380,2,2.35],[1900,375,3,2.65],[2480,380,1,2.45]] as const;
  for(const [x,y,frame,scale] of foreground)this.add.sprite(x,y,'environment-atlas',frame).setScale(scale).setScrollFactor(1.08).setDepth(28).setAlpha(.82).setTint(0x344945);
  this.add.rectangle(1250,270,2500,540,0x02070c,.16).setScrollFactor(0).setDepth(8).setBlendMode(Phaser.BlendModes.MULTIPLY);
  const amber=this.add.circle(this.ctx.save.level===2?2070:1500,350,this.ctx.save.level===2?180:95,0xd86820,this.ctx.save.level===2?.16:.06).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);this.tweens.add({targets:amber,alpha:{from:amber.alpha*.55,to:amber.alpha},scale:{from:.88,to:1.08},duration:1800,yoyo:true,repeat:-1,ease:'Sine.inOut'});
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
  if(task.kind==='rope'){rect.setVisible(false);arm.setVisible(false);const rope=this.add.sprite(0,-28,'rope-items',0).setDisplaySize(70,70);c.add(rope);light.setFillStyle(0xffa24f).setRadius(7);this.tweens.add({targets:rope,y:'-=6',duration:900,yoyo:true,repeat:-1,ease:'Sine.inOut'});}
  if(task.kind==='map'){rect.setDisplaySize(42,31).setFillStyle(0xd8c8a4);arm.setVisible(false);light.setFillStyle(0xff9b43).setRadius(5);}
  if(task.kind==='elixir'){rect.setDisplaySize(18,38).setFillStyle(0xd87821).setStrokeStyle(2,0xffd879);arm.setVisible(false);light.setFillStyle(0xffd071).setRadius(14).setAlpha(.65);this.tweens.add({targets:[rect,light],y:'-=8',alpha:{from:.55,to:1},duration:950,yoyo:true,repeat:-1,ease:'Sine.inOut'});}
  const id=`${this.ctx.save.level}:${task.id}`;const done=this.ctx.save.solved.includes(id);if(done)c.setAlpha(.35);this.props.push({task,visual:c,done});
 }
 private addFriend(role:Role){if(this.friends.some(s=>s.getData('role')===role))return;const s=this.add.sprite(this.player.x-70-this.friends.length*40,436,`actor-${role}`,`IDLE-1-0`).setDepth(9);s.setData('role',role);this.friends.push(s);}
 private checkComplete(){const complete=this.level.boss?this.witchHealth<=0:this.props.every(p=>p.done);if(complete){this.gate.disableBody(true,false);this.gate.setAlpha(.18);}return complete;}
 private interact(prop:Prop){
  if(prop.done)return;const {task}=prop;
  if(task.requires?.some(id=>!this.ctx.save.solved.includes(`${this.ctx.save.level}:${id}`))){this.hint='O circuito não responde. Termine a etapa anterior.';this.subtitleUntil=this.time.now+2500;return;}
  prop.done=true;this.ctx.save.solved.push(`${this.ctx.save.level}:${task.id}`);prop.visual.setAlpha(.4);
  this.state=task.kind==='door'?'DOOR':task.kind==='cable'?'CABLE':'INTERACT';this.stateUntil=this.time.now+900;this.ctx.audio.tone(task.kind==='door'?'door':'lever');
  this.tweens.add({targets:prop.visual,angle:task.kind==='lever'?20:0,y:prop.visual.y-(task.kind==='door'?55:0),duration:800});
  if(task.role){const list:Role[]=task.role==='mulher'?['mulher','homem']:[task.role];for(const role of list){if(!this.ctx.save.party.includes(role))this.ctx.save.party.push(role);this.addFriend(role);}}
  if(task.kind==='memory'){this.cameras.main.flash(1700,180,208,192);this.witch?.play('bruxa-CHECKPOINT--1');this.hint='Antes da máquina, ela protegia a vida que agora a aprisiona.';this.subtitleUntil=this.time.now+6000;}
  if(task.kind==='choice'){this.ctx.save.ending=task.value||'machine';this.cameras.main.flash(700,task.value==='leave'?120:190,180,180);}
  if(task.kind==='rope'){this.createRopeBelt();this.hint='Corda coletada. Aproxime-se do ponto laranja e pressione R.';this.subtitleUntil=this.time.now+5000;}
  if(task.kind==='elixir'){this.ctx.save.ending='elixir-found';this.cameras.main.zoomTo(1.22,900,'Sine.easeInOut');this.cameras.main.flash(900,255,167,55);this.cameras.main.shake(550,.004);this.hint='Elixir encontrado! Volte para a saída à esquerda.';this.subtitleUntil=this.time.now+7000;this.ctx.audio.tone('checkpoint');this.time.delayedCall(1200,()=>this.cameras.main.zoomTo(1,800));}
  this.ctx.save.x=Math.min(task.x+40,2250);this.checkpointX=this.ctx.save.x;this.ctx.checkpoint();this.atmosphere.burst(task.x,prop.visual.y-40,0xc6e8df);this.checkComplete();
 }
 update(time:number,delta:number){
  if(!this.player)return;const input=this.ctx.input;if(this.ctx.qa?.running)this.autoPlay();if(input.take('pause')){this.ctx.pause();return;}
  this.atmosphere.update(time,this.ctx.save.settings.quality,!!this.level.boss||this.level.stealth===true);
  if(!this.active||this.transition)return;
  if(this.abilitySprite)return;
  if(input.take('attack')){this.useAbility('attack');return}if(input.take('rope')){this.useAbility('rope');return}
  const dt=Math.min(delta/1000,.04),body=this.player.body as Phaser.Physics.Arcade.Body;
  if(this.player.y>670){this.die();return;}
  const axis=input.axis || (Number(input.held.has('right'))-Number(input.held.has('left')));
  const crouch=input.held.has('crouch');const wasGrounded=this.grounded,touchingGround=body.blocked.down||body.touching.down;if(touchingGround)this.lastGroundedAt=time;this.grounded=touchingGround||time-this.lastGroundedAt<75;
  const ropeClimb=!!this.ropeActiveX&&Math.abs(this.player.x-this.ropeActiveX)<30&&this.player.y>245;const ladder=ropeClimb||this.ladderXs.some(x=>Math.abs(this.player.x-x)<26)&&((input.held.has('up')||crouch)||this.state==='CLIMB');
  const wet=!!this.level.water&&this.player.x>860&&this.player.x<1550&&!this.props.some(p=>p.task.kind==='pump'&&p.done);
  let locked=time<this.stateUntil;
  if(input.take('jump'))this.jumpBufferedUntil=time+180;let jump=this.jumpBufferedUntil>time&&(this.grounded||time-this.lastGroundedAt<130);if(locked&&this.state==='LAND'&&jump)locked=false;else if(locked)jump=false;
  body.setAllowGravity(!ladder);
  if(ladder){body.setVelocityY(input.held.has('up')?(ropeClimb?-112:-145):crouch?112:0);body.setVelocityX(ropeClimb?0:axis*100);this.player.setX(ropeClimb?this.ropeActiveX:this.player.x);this.state='CLIMB';if(ropeClimb&&this.player.y<=270){this.ropeActiveX=0;this.player.setPosition(this.player.x+70,275);body.setAllowGravity(true);this.state='LAND';this.stateUntil=time+180;}}
  else if(!locked){
   this.runTime=input.held.has('run')&&Math.abs(axis)>.1?this.runTime+dt:0;
   const sprint=this.runTime>1.2&&this.energy>.05;const run=input.held.has('run')&&this.energy>.05;
   this.energy=Phaser.Math.Clamp(this.energy+(sprint?-.22:.14)*dt,0,1);
   const speed=crouch?80:wet?110:sprint?350:run?245:145;
   this.player.setAccelerationX(axis*1250);this.player.setMaxVelocity(speed,800);
   if(!axis)this.player.setAccelerationX(0);
   this.state=wet?'SWIM':crouch?(axis?'CROUCH_WALK':'CROUCH'):sprint?'SPRINT':run?'RUN':axis?'WALK':'IDLE';
   if(jump){this.jumpBufferedUntil=0;this.grounded=false;this.stateUntil=0;body.setVelocityY(-515);this.ctx.audio.tone('step');}
   if(!input.held.has('jump')&&body.velocity.y< -250)body.setVelocityY(-250);
   if(!this.grounded)this.state=body.velocity.y<0?'JUMP':'FALL';
   if(!wasGrounded&&touchingGround){this.state='LAND';this.stateUntil=time+170;this.cameras.main.shake(90,.002);this.atmosphere.burst(this.player.x,this.player.y+52);}
  } else if(time>this.knockbackUntil)this.player.setAccelerationX(0).setVelocityX(0);
  // Keep feet stationary while the crouched collision shape shrinks.
  body.setSize(25,crouch?47:82,false);body.setOffset(51,crouch?71:38);
  if(axis)this.facing=axis<0?-1:1;
  if(this.crate&&input.held.has('interact')&&Math.abs(this.player.x-this.crate.x)<85&&axis){this.crate.setVelocityX(axis*100);this.state=axis===this.facing?'PUSH':'PULL';}
  const near=this.props.find(p=>!p.done&&Math.abs(p.task.x-this.player.x)<85&&Math.abs(p.visual.y-(this.player.y+45))<110);
  const interactPressed=input.take('interact');if(interactPressed&&near&&!locked)this.interact(near);
  this.player.setFlipX(this.facing<0);this.playPlayerAnimation();
  if(this.ropeBelt){this.ropeBelt.setPosition(this.player.x-this.facing*16,this.player.y+18).setFlipX(this.facing<0).setVisible(!this.abilitySprite&&!ropeClimb);}
  if(Math.abs(body.velocity.x)>60&&this.grounded&&time>this.nextStep){this.ctx.audio.tone(wet?'water':'step');this.nextStep=time+(this.state==='SPRINT'?160:290);}
  if(Math.abs(body.velocity.x)>210&&time>this.particlesAt){this.atmosphere.burst(this.player.x,this.player.y+52,wet?0xa6c5cc:0x899589);this.particlesAt=time+180;}
  for(let i=0;i<this.friends.length;i++){const s=this.friends[i],target=this.player.x-this.facing*(75+i*45);const dx=target-s.x;s.x+=Phaser.Math.Clamp(dx,-180*dt,180*dt);s.y=Phaser.Math.Linear(s.y,this.player.y,.05);const role=s.getData('role') as Role;s.play(`${role}-${Math.abs(dx)>25?'WALK':'IDLE'}-${this.facing}`,true);}
  this.updateEnemies(time,dt,crouch);
  for(let i=0;i<this.bridges.length;i++){const b=this.bridges[i];if(Math.abs(this.player.x-b.x)<80&&!this.bridgeTriggered.has(i)){this.bridgeTriggered.add(i);this.cameras.main.shake(350,.004);this.time.delayedCall(600,()=>{b.disableBody();this.tweens.add({targets:b,y:760,angle:30,duration:700});});}}
  if(this.level.boss)this.updateBoss(time);
  if(this.player.x>1200&&this.checkpointX<1100&&!this.level.bridge){this.checkpointX=1200;this.ctx.save.x=1200;this.ctx.checkpoint();}
  const complete=this.checkComplete();
  if(this.ctx.save.level===levels.length-1&&complete&&this.player.x<82){this.ctx.finish();return;}if(this.ctx.save.level<levels.length-1&&this.player.x>2380&&complete)this.next();
  const objective=this.level.tasks.find(task=>!this.props.find(p=>p.task===task)?.done)?.label;
  const nearAnchor=this.ropeAnchors.some(x=>Math.abs(x-this.player.x)<130);
  const message=near?`[ E ]  ${near.task.label}`:nearAnchor?this.hasRope()?'[ R ]  Prender a corda e escalar':'◇ Encontre a corda para usar este ponto':time<this.subtitleUntil&&this.ctx.save.settings.subtitles?`${this.ctx.save.level+1} · ${this.level.title}\n${this.hint}`:this.energy<.95?`Fôlego ${Math.round(this.energy*100)}%`:objective?`◇ ${objective}`:'→ Siga para a saída';
  this.ctx.ui.message(message);
 }
 private updateEnemies(time:number,dt:number,crouch:boolean){
  for(const enemy of this.enemies){const s=enemy.sprite,dx=this.player.x-s.x,distance=Math.abs(dx);const protectedByLight=this.props.some(p=>p.done&&p.task.kind==='generator'&&Math.abs(s.x-p.task.x)<310);const detection=crouch?270:560;
   if(protectedByLight)enemy.mode='retreat';
   else if(enemy.mode==='retreat'&&time<enemy.retreatUntil){/* Mantém espaço depois da investida. */}
   else if(distance<82&&time>enemy.attackReady){enemy.mode='attack';enemy.attackReady=time+2300;enemy.pauseUntil=time+320;enemy.attackDirection=Math.sign(dx)||enemy.direction;}
   else if(distance<detection){enemy.lastSeen=time;if(enemy.mode==='patrol'||enemy.mode==='sniff'){enemy.mode='warn';enemy.pauseUntil=time+650;if(!this.wolvesHowled){this.wolvesHowled=true;this.ctx.audio.tone('wolf');this.cameras.main.shake(320,.004);this.hint='Um uivo atravessa a mata. O lobo percebeu seu movimento.';this.subtitleUntil=time+3500;}}else if(enemy.mode==='warn'&&time>enemy.pauseUntil)enemy.mode='chase';else if(enemy.mode!=='warn'&&enemy.mode!=='attack')enemy.mode='chase';}
   else if(time-enemy.lastSeen<2200)enemy.mode='sniff';else if(time>enemy.pauseUntil){enemy.mode='patrol';if(Math.abs(s.x-enemy.home)>260)enemy.direction=s.x>enemy.home?-1:1;else if(Math.random()<.004){enemy.direction*=-1;enemy.pauseUntil=time+700;}}
   let vx=0;if(enemy.mode==='chase')vx=distance<105?0:Math.sign(dx)*185;else if(enemy.mode==='attack')vx=time>enemy.pauseUntil?enemy.attackDirection*310:0;else if(enemy.mode==='retreat')vx=-enemy.attackDirection*220;else if(enemy.mode==='patrol'&&time>enemy.pauseUntil)vx=enemy.direction*48;
   const direction=vx?Math.sign(vx):Math.sign(dx||enemy.direction);s.setFlipX(direction<0).setVelocityX(vx).setDisplaySize(128,128);const animation=enemy.mode==='attack'?'ATTACK':enemy.mode==='warn'?'WARN':enemy.mode==='retreat'?'RETREAT':enemy.mode==='sniff'?'SNIFF':Math.abs(vx)>120?'RUN':Math.abs(vx)>5?'WALK':'IDLE';s.play(`wolf-real-${animation}-${direction}`,true);
   const b=s.body as Phaser.Physics.Arcade.Body;if((b.blocked.left||b.blocked.right||(s.x>950&&s.x<1160))&&b.blocked.down){b.setVelocityY(-340);enemy.direction*=-1;}
   if(s.y>700){s.setPosition(enemy.home,420);s.setVelocityY(0);}
   if(enemy.mode==='attack'&&time>enemy.pauseUntil+520){enemy.mode='retreat';enemy.retreatUntil=time+850;}
   if(enemy.mode==='attack'&&distance<68&&Math.abs(this.player.y-s.y)<62&&time>this.invulnerable){this.ctx.audio.tone('wolf');this.hurt(time,s.x);enemy.mode='retreat';enemy.retreatUntil=time+1100;s.setVelocityX(-enemy.attackDirection*260);}
   void dt;
  }
 }
 private updateBoss(time:number){
  const witch=this.witch;
  if(!witch?.active||this.witchHealth<=0)return;
  witch.x=1760+Math.sin(time*.00075)*260;witch.y=335+Math.sin(time*.0014)*28;witch.setFlipX(this.player.x<witch.x);
  const animation=time>this.attackAt-900?'witch-cast-loop':'witch-walk-loop';
  if(this.anims.exists(animation)&&witch.anims.currentAnim?.key!==animation)witch.play(animation);
  if(time>this.attackAt){this.attackAt=time+3800;const x=this.player.x;const warning=this.add.rectangle(x,496,90,6,0xe09663,.8).setDepth(13);this.rootWarning=warning;
   const ember=this.add.circle(witch.x-35,witch.y-10,18,0xff6d25,.75).setDepth(15).setBlendMode(Phaser.BlendModes.ADD);this.tweens.add({targets:ember,x,y:455,duration:1050,ease:'Quad.in',onComplete:()=>{if(ember.active)ember.destroy()}});
   this.cameras.main.flash(120,255,111,45,false);
   this.time.delayedCall(1150,()=>{if(!this.active||!witch.active||this.witchHealth<=0){if(warning.active)warning.destroy();return}warning.setSize(55,150).setY(425).setFillStyle(0x8a3d26);this.cameras.main.shake(190,.006);if(Math.abs(this.player.x-x)<58&&this.player.y>300)this.hurt(this.time.now,witch.x);this.time.delayedCall(700,()=>{if(warning.active)warning.destroy()});});}
 }
 private hurt(time:number,sourceX=this.player.x-this.facing*30){this.invulnerable=time+1900;this.knockbackUntil=time+360;this.state='HURT';this.stateUntil=time+360;this.player.setAccelerationX(0).setVelocity(Math.sign(this.player.x-sourceX)*285,-245);this.ctx.audio.tone('hurt');this.cameras.main.shake(180,.006);this.player.setTint(0xe1a389);this.time.delayedCall(500,()=>this.player.clearTint());this.health--;this.hint=`Perigo! ${this.health} chances restantes. Corra e procure a luz.`;this.subtitleUntil=time+2000;if(this.health<=0)this.die();}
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
 private next(){if(this.transition)return;this.transition=true;this.ctx.input.clear();this.cameras.main.fadeOut(650,4,12,18);this.time.delayedCall(700,()=>{if(this.ctx.save.level===levels.length-1){this.ctx.finish();return;}this.ctx.save.level++;this.ctx.save.x=100;this.ctx.checkpoint();this.scene.restart({context:this.ctx});});}
}
