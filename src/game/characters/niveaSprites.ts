import * as Phaser from 'phaser';
import type {Action} from '../data';

const sheets={idle:'idle.png',walk:'walk.png',run:'run.png',jump:'jump.png',interact:'interact.png',climb:'climb.png',crouch:'crouch-push.png'} as const;
export function preloadNiveaSprites(scene:Phaser.Scene){for(const [name,file] of Object.entries(sheets)){const key=`nivea-real-${name}`;if(!scene.textures.exists(key))scene.load.spritesheet(key,`/game/sprites/nivea/${file}`,{frameWidth:128,frameHeight:128,endFrame:11});}}
const clips:Record<Action,{sheet:keyof typeof sheets;frames:number[];rate:number;repeat?:number}>={
 IDLE:{sheet:'idle',frames:[8,9,10,11],rate:3},BREATHE:{sheet:'idle',frames:[8,9,10,11,10,9],rate:3},WALK:{sheet:'walk',frames:[8,9,10,11],rate:8},RUN:{sheet:'run',frames:[0,1,2,3,4,5,6,7,8,9,10,11],rate:14},SPRINT:{sheet:'run',frames:[0,1,2,3,4,5,6,7,8,9,10,11],rate:19},
 JUMP:{sheet:'jump',frames:[8,9,10],rate:9,repeat:0},FALL:{sheet:'jump',frames:[10,11],rate:5},LAND:{sheet:'jump',frames:[11,8],rate:8,repeat:0},CROUCH:{sheet:'crouch',frames:[0,1,2,3],rate:4},CROUCH_WALK:{sheet:'crouch',frames:[0,1,2,3],rate:8},PUSH:{sheet:'crouch',frames:[4,5,6,7],rate:7},PULL:{sheet:'crouch',frames:[8,9,10],rate:7},
 CLIMB:{sheet:'climb',frames:[0,1,2,3],rate:7},DESCEND:{sheet:'climb',frames:[4,5,6,7],rate:7},SWIM:{sheet:'jump',frames:[8,9,10,11],rate:7},INTERACT:{sheet:'interact',frames:[0,1,2,3,4,5,6,7],rate:8,repeat:0},DOOR:{sheet:'interact',frames:[0,1,2,3],rate:7,repeat:0},CABLE:{sheet:'interact',frames:[4,5,6,7],rate:7,repeat:0},
 HURT:{sheet:'jump',frames:[11,10],rate:7,repeat:0},SLIP:{sheet:'jump',frames:[9,10,11],rate:8,repeat:0},COLLAPSE:{sheet:'crouch',frames:[8,9,10],rate:6,repeat:0},RISE:{sheet:'crouch',frames:[3,2,1,0],rate:7,repeat:0},DEAD:{sheet:'crouch',frames:[8,9,10],rate:4,repeat:0},CHECKPOINT:{sheet:'interact',frames:[8,9,10,11],rate:6,repeat:0},CUTSCENE:{sheet:'idle',frames:[8,9,10,11],rate:3},
};
export function buildNiveaAnimations(scene:Phaser.Scene){for(const [action,clip] of Object.entries(clips) as [Action,(typeof clips)[Action]][]){for(const direction of [-1,1]){const key=`nivea-${action}-${direction}`;if(!scene.anims.exists(key))scene.anims.create({key,frames:clip.frames.map(frame=>({key:`nivea-real-${clip.sheet}`,frame})),frameRate:clip.rate,repeat:clip.repeat??-1});}}}
