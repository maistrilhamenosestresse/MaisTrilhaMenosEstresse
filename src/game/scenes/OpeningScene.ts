import * as Phaser from 'phaser';
import { buildAtlases } from '../characters/atlas';
import { Atmosphere } from '../systems/Atmosphere';
import { levels } from '../data';
import {buildNiveaAnimations,preloadNiveaSprites} from '../characters/niveaSprites';
export class OpeningScene extends Phaser.Scene {
 private atmosphere?:Atmosphere;
 constructor(){super('opening');}
 preload(){this.load.image('opening-background','/game/backgrounds/forest-cave-level-01.png');preloadNiveaSprites(this);}
 create(){
  buildAtlases(this);buildNiveaAnimations(this);this.add.image(480,270,'opening-background').setDisplaySize(1400,540).setDepth(-25);this.atmosphere=new Atmosphere(this,levels[0]);
  const nivea=this.add.sprite(610,433,'nivea-real-idle',8).setScale(1.02).play('nivea-BREATHE-1');
  this.tweens.add({targets:nivea,y:'-=4',duration:1700,yoyo:true,repeat:-1,ease:'Sine.inOut'});
  this.cameras.main.fadeIn(3000,0,0,0);this.cameras.main.zoomTo(1.08,6000,Phaser.Math.Easing.Sine.InOut);
  const beam=this.add.rectangle(220,280,55,800,0xff9a45,.07).setAngle(23);this.tweens.add({targets:beam,x:900,duration:8000,yoyo:true,repeat:-1});
 }
 update(time:number){this.atmosphere?.update(time,'medium',false);}
}
