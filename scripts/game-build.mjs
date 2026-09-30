import {build} from 'vite';
import {cp,mkdir} from 'node:fs/promises';
await build({configFile:'game-web/vite.config.ts'});
await mkdir('dist-game/game2d/optimized',{recursive:true});
for(let i=1;i<=15;i++){
 const file=`scene-${String(i).padStart(2,'0')}.webp`;
 await cp(`public/game2d/optimized/${file}`,`dist-game/game2d/optimized/${file}`);
}
await cp('public/game','dist-game/game',{recursive:true});
