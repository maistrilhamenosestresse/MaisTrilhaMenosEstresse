import * as Phaser from 'phaser';
import type { Level } from '../data';
export class Atmosphere {
 private rain:Phaser.GameObjects.Graphics;private fog:Phaser.GameObjects.Graphics;private roots:Phaser.GameObjects.Graphics;
 private drops=Array.from({length:150},(_,i)=>({x:(i*173)%960,y:(i*97)%540}));
 constructor(private scene:Phaser.Scene,level:Level){
  // Distant sky, skyline, forest, structures and foreground have independent scroll factors.
  scene.add.rectangle(480,270,960,540,0x0b1d28).setScrollFactor(0).setDepth(-30);
  const g=scene.add.graphics().setScrollFactor(.12).setDepth(-28);g.fillStyle(0x334854,.3);
  for(let i=0;i<30;i++)g.fillRect(i*130,60+(i%4)*30,60,440);
  const trees=scene.add.graphics().setScrollFactor(.4).setDepth(-10);trees.lineStyle(6,0x071a20,.28);
  for(let i=0;i<20;i++){const x=i*230;trees.lineBetween(x,0,x+20,520);for(let j=0;j<5;j++)trees.lineBetween(x+j*3,80+j*60,x-45-(j%2)*22,35+j*60);}
  const foreground=scene.add.graphics().setScrollFactor(1.18).setDepth(20);foreground.fillStyle(0x020a0e,.95);
  for(let i=0;i<22;i++){foreground.fillRect(i*210,0,3,45+i%3*12);foreground.fillEllipse(i*190,545,130,50);for(let j=0;j<5;j++)foreground.fillEllipse(i*190+j*7,524-j*5,12,4);}
  const beams=scene.add.graphics().setScrollFactor(.7).setDepth(8);beams.fillStyle(0xd4e1d4,.055);
  for(let i=0;i<6;i++)beams.fillTriangle(320+i*510,0,130+i*510,490,530+i*510,490);
  this.rain=scene.add.graphics().setScrollFactor(0).setDepth(25);
  this.fog=scene.add.graphics().setScrollFactor(0).setDepth(15);
  this.roots=scene.add.graphics().setDepth(9);
  if(level.water){const water=scene.add.rectangle(1200,484,700,38,0x254450,.7).setDepth(7);scene.tweens.add({targets:water,alpha:.4,duration:1900,yoyo:true,repeat:-1});}
 }
 update(time:number,quality:string,corrupt:boolean){
  const count=quality==='low'?35:quality==='high'?150:75;
  this.rain.clear().lineStyle(1,0xb8d4da,.18);
  for(let i=0;i<count;i++){const d=this.drops[i];const x=(d.x+time*.045)%960,y=(d.y+time*(i%2?.35:.48))%540;this.rain.lineBetween(x,y,x-4,y-13);}
  this.fog.clear();for(let i=0;i<5;i++){this.fog.fillStyle(0x9fb8bd,.024);this.fog.fillEllipse(((i*260+time*.012)%1400)-200,400+Math.sin(time*.0006+i)*25,560,130);}
  this.roots.clear();if(corrupt){for(let i=0;i<8;i++){this.roots.lineStyle(6,0x352d2c,.85);this.roots.beginPath();this.roots.moveTo(i*350,495);for(let j=1;j<12;j++)this.roots.lineTo(i*350+j*8+Math.sin(time*.002+j+i)*14,495-j*9);this.roots.strokePath();}}
 }
 burst(x:number,y:number,color=0xbac5ba){
  for(let i=0;i<7;i++){const p=this.scene.add.circle(x,y,1+Math.random()*2,color,.6).setDepth(21);this.scene.tweens.add({targets:p,x:x+(Math.random()-.5)*55,y:y-10-Math.random()*24,alpha:0,duration:450,onComplete:()=>p.destroy()});}
 }
}
