import * as Phaser from 'phaser';
import { frames, type Role, type Action } from '../data';

export const roles:Role[]=['nivea','estagiario','motorista','mulher','homem','bruxa','lobo'];
const W=96,H=128;
const configs:Record<Role,{pants:string;pack:string;hair:string;wide:number;height:number;hat:boolean}>= {
 nivea:{pants:'#9b927b',pack:'#9e3e62',hair:'#67452e',wide:1,height:1,hat:true},
 estagiario:{pants:'#867f69',pack:'#414838',hair:'#30291f',wide:1.1,height:1.05,hat:false},
 motorista:{pants:'#434a44',pack:'#344148',hair:'#30291f',wide:1.7,height:1,hat:true},
 mulher:{pants:'#8d8872',pack:'#41493d',hair:'#312b23',wide:1,height:1.08,hat:false},
 homem:{pants:'#7d806d',pack:'#4a5143',hair:'#3c3324',wide:1.05,height:.94,hat:true},
 bruxa:{pants:'#554c31',pack:'#554c31',hair:'#593d29',wide:1.15,height:1.1,hat:false},
 lobo:{pants:'#141e22',pack:'#141e22',hair:'#141e22',wide:1,height:1,hat:false},
};
function render(c:CanvasRenderingContext2D,role:Role,action:Action,t:number,dir:number){
 const cfg=configs[role],cycle=t*Math.PI*2;
 const locomotion=['WALK','RUN','SPRINT','CROUCH_WALK','PUSH','PULL','SWIM','CLIMB','DESCEND'].includes(action);
 const speed=action==='SPRINT'?1.2:action==='RUN'?1:.65;
 const stride=locomotion?Math.sin(cycle)*speed:Math.sin(cycle)*.035;
 const crouch=['CROUCH','CROUCH_WALK','LAND'].includes(action);
 const dead=['DEAD','COLLAPSE','SLIP'].includes(action);
 const reach=['INTERACT','DOOR','CABLE','PUSH','PULL','CLIMB','DESCEND','CHECKPOINT'].includes(action);
 const limb=(x:number,y:number,len:number,angle:number,width:number,color:string)=>{
  c.save();c.translate(x,y);c.rotate(angle);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(0,0);c.lineTo(0,len);c.stroke();c.restore();
 };
 const ellipse=(x:number,y:number,rx:number,ry:number,color:string)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();};
 c.save();c.translate(48,118);
 if(dead){c.rotate(dir*(action==='DEAD'?1.4:t*1.4));c.translate(0,20*t);}
 if(action==='RISE'){c.rotate(dir*(1-t));}
 c.scale(cfg.height,cfg.height);
 if(role==='lobo'){
  c.translate(0,-19);ellipse(0,0,28,11,'#172329');ellipse(-dir*7,-4,20,9,'#26343a');
  for(let i=0;i<4;i++)limb(-20+i*12,5,20,Math.sin(cycle+i*Math.PI)* (locomotion?.7:.05),5,'#142126');
  ellipse(dir*29,-8,13,11,'#1c282d');ellipse(dir*40,-4,8,5,'#111d22');
  c.fillStyle='#152027';c.beginPath();c.moveTo(dir*21,-14);c.lineTo(dir*24,-30);c.lineTo(dir*32,-16);c.fill();
  limb(-dir*26,-2,23,dir*1.1+stride*.3,7,'#18252a');ellipse(dir*34,-12,1.6,1.3,action==='HURT'?'#b06654':'#cddbcf');c.restore();return;
 }
 const bob=locomotion?Math.abs(Math.sin(cycle))*2:Math.sin(cycle)*.6;
 c.translate(0,(crouch?19:0)+bob);
 if(role==='bruxa')c.rotate(dir*.23);
 if(action==='HURT')c.rotate(-dir*.15*Math.sin(t*Math.PI));
 c.rotate(dir*(action==='SPRINT'?.15:action==='RUN'?.08:0));
 const legLength=crouch?20:30;
 const air=action==='JUMP'?-dir*.55:action==='FALL'?dir*.2:0;
 limb(-5,-legLength-3,legLength,-stride*.7+air,9,cfg.pants);
 limb(5,-legLength-3,legLength,stride*.7-air,10,cfg.pants);
 ellipse(-5-Math.sin(-stride*.7+air)*legLength+dir*3,-3,9,4,'#172127');
 ellipse(5-Math.sin(stride*.7-air)*legLength+dir*3,-2,9,4,'#1c292e');
 const torso=-legLength-25;
 // Far arm, torso, cargo pocket, asymmetric backpack and lit edge.
 limb(-dir*3,torso-10,27,reach?-dir*(1+.4*Math.sin(cycle)):-stride*.8,7,'#172b3c');
 ellipse(0,torso,12*cfg.wide,22,'#213847');
 ellipse(dir*3,torso-2,8*cfg.wide,18,'#2d4450');
 ellipse(-dir*(11*cfg.wide),torso+2+Math.sin(cycle+.8),8,20,cfg.pack);
 c.strokeStyle='#9e9b82';c.lineWidth=1;c.beginPath();c.moveTo(-dir*11,torso-16);c.lineTo(-dir*13,torso+18);c.stroke();
 c.fillStyle='#6a6b58';c.fillRect(-3,torso+24,9,7);
 if(role==='bruxa'){
  c.fillStyle='#50472f';c.beginPath();c.moveTo(-16,torso-14);c.lineTo(21,-3);c.lineTo(-23,-1);c.fill();
  for(let i=0;i<13;i++)ellipse(-dir*13+Math.sin(i*3)*9,torso-37+i*4,8,9,cfg.hair);
  c.fillStyle='#785f3b';c.fillRect(-6,torso,16,29);c.fillStyle='#764531';c.fillRect(-2,torso+19,4,4);
 }
 const head=torso-31;
 if(['nivea','mulher'].includes(role)){
  for(let i=0;i<6;i++)ellipse(-dir*(7+i*1.4)+Math.sin(cycle-i*.45)*2,head+i*4,5,7,cfg.hair);
 }
 ellipse(0,head,8,11,'#a18369');ellipse(-dir*3,head-4,7,8,cfg.hair);
 ellipse(dir*4,head+1,4,7,'#ac9278');
 if(cfg.hat){ellipse(0,head-7,10,5,role==='motorista'?'#243b4a':'#afa58b');ellipse(dir*(role==='homem'?0:7),head-4,role==='homem'?16:11,2,'#b9ad91');}
 if(['estagiario','motorista'].includes(role))ellipse(dir*3,head+6,6,5,cfg.hair);
 if(role==='motorista'){c.fillStyle='#101e28';c.fillRect(dir>0?0:-9,head-2,10,4);}
 if(role==='bruxa'){ellipse(-2,head-4,12,12,cfg.hair);ellipse(dir*5,head+2,5,9,'#302e23');}
 const angle=reach?-dir*(1.2+.3*Math.sin(cycle)):stride*.8;
 limb(dir*7,torso-11,role==='bruxa'?35:28,angle,7,role==='bruxa'?'#5b5038':'#2a4150');
 ellipse(dir*7-Math.sin(angle)*(role==='bruxa'?35:28),torso-11+Math.cos(angle)*(role==='bruxa'?35:28),3.5,4,'#9a8266');
 // Constant world-left light, separately drawn in each direction.
 c.strokeStyle='#cad4cc55';c.lineWidth=1;c.beginPath();c.moveTo(-10*cfg.wide,torso-16);c.lineTo(-12*cfg.wide,torso+9);c.stroke();
 c.restore();
}
export function buildAtlases(scene:Phaser.Scene){
 for(const role of roles){
  const key=`actor-${role}`;if(scene.textures.exists(key))continue;
  const total=Object.values(frames).reduce((a,b)=>a+b,0)*2;
  const canvas=document.createElement('canvas');canvas.width=W*16;canvas.height=H*Math.ceil(total/16);
  const c=canvas.getContext('2d')!;const texture=scene.textures.addCanvas(key,canvas)!;
  let n=0;
  for(const action of Object.keys(frames) as Action[])for(const dir of [-1,1]){
   const names:string[]=[];
   for(let i=0;i<frames[action];i++,n++){
    const x=n%16*W,y=Math.floor(n/16)*H; c.save();c.translate(x,y);render(c,role,action,i/frames[action],dir);c.restore();
    const name=`${action}-${dir}-${i}`;texture.add(name,0,x,y,W,H);names.push(name);
   }
   scene.anims.create({key:`${role}-${action}-${dir}`,frames:names.map(frame=>({key,frame})),frameRate:action==='SPRINT'?20:action==='RUN'?16:10,repeat:['DEAD','HURT','LAND','JUMP','RISE'].includes(action)?0:-1});
  }
  texture.refresh();
 }
 const g=scene.add.graphics();g.fillStyle(0xffffff);g.fillRect(0,0,4,4);g.generateTexture('pixel',4,4);g.destroy();
}
