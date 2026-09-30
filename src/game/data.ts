export type Role = 'nivea' | 'estagiario' | 'motorista' | 'mulher' | 'homem' | 'bruxa' | 'lobo';
export type Action = 'IDLE' | 'BREATHE' | 'WALK' | 'RUN' | 'SPRINT' | 'JUMP' | 'FALL' | 'LAND' | 'CROUCH' | 'CROUCH_WALK' | 'PUSH' | 'PULL' | 'CLIMB' | 'DESCEND' | 'SWIM' | 'INTERACT' | 'DOOR' | 'CABLE' | 'HURT' | 'SLIP' | 'COLLAPSE' | 'RISE' | 'DEAD' | 'CHECKPOINT' | 'CUTSCENE';
export const frames:Record<Action,number>={IDLE:8,BREATHE:6,WALK:8,RUN:10,SPRINT:12,JUMP:6,FALL:4,LAND:5,CROUCH:6,CROUCH_WALK:8,PUSH:8,PULL:8,CLIMB:8,DESCEND:8,SWIM:8,INTERACT:10,DOOR:10,CABLE:8,HURT:5,SLIP:6,COLLAPSE:8,RISE:8,DEAD:8,CHECKPOINT:12,CUTSCENE:8};
export type PropKind='map'|'lever'|'generator'|'door'|'cable'|'elixir'|'wolf'|'pump'|'rescue'|'panel'|'ladder'|'cart'|'memory'|'choice';
export type Task={id:string;kind:PropKind;x:number;label:string;requires?:string[];role?:Role;value?:string};
export type Level={title:string;background:number;intro:string;objective:string;tasks:Task[];water?:boolean;chase?:boolean;bridge?:boolean;climb?:boolean;stealth?:boolean;boss?:boolean};
export const levels:Level[]=[
 {title:'A trilha de entrada',background:1,objective:'Encontre o mapa rasgado',intro:'Uma luz atravessa a névoa. Há um mapa preso na árvore e pegadas recentes no barro.',tasks:[{id:'map',kind:'map',x:560,label:'Examinar o mapa rasgado'},{id:'passage',kind:'door',x:1850,label:'Abrir a passagem',requires:['map']}]},
 {title:'A estação abandonada',background:11,objective:'Restaure a passagem industrial',intro:'A antiga estação ainda respira. Conecte o gerador e acione a alavanca antes que os lobos se aproximem.',water:true,chase:true,tasks:[{id:'power',kind:'generator',x:650,label:'Ligar o gerador antigo'},{id:'lever',kind:'lever',x:1550,label:'Acionar a alavanca',requires:['power']},{id:'gate',kind:'door',x:2100,label:'Abrir o portão',requires:['lever']}]},
 {title:'A clareira do elixir',background:12,objective:'Encontre a Cerveja Sagrada',intro:'Sob a árvore antiga, o brilho âmbar revela o altar. Pegue o elixir e volte para a saída.',chase:true,boss:true,tasks:[{id:'elixir',kind:'elixir',x:2070,label:'Coletar a Cerveja Sagrada'}]},
];
export const victoryText='Você encontrou a Cerveja Sagrada!\nParabéns, aventureiro. Seu desconto foi desbloqueado.';
