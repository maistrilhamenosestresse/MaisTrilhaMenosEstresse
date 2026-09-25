import type { Save } from './systems/SaveSystem';
import type { InputSystem } from './systems/InputSystem';
import type { AudioSystem } from './systems/AudioSystem';
import type { GameUI } from './ui/GameUI';
export type GameContext = {save:Save;input:InputSystem;audio:AudioSystem;ui:GameUI;menu:()=>void;pause:()=>void;finish:()=>void;checkpoint:()=>void;qa?:{running:boolean;report:(text:string)=>void;};};
