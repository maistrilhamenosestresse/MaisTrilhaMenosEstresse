export class InputSystem {
 held=new Set<string>(); pressed=new Set<string>(); axis=0;
 private custom:Record<string,string>={};
 private onDown=(e:KeyboardEvent)=>{const k=this.map(e.code);if(k){e.preventDefault();if(!this.held.has(k))this.pressed.add(k);this.held.add(k);}};
 private onUp=(e:KeyboardEvent)=>{const k=this.map(e.code);if(k)this.held.delete(k);};
 private reset=()=>{this.held.clear();this.pressed.clear();this.axis=0;};
 constructor(private root:HTMLElement,controls?:Record<string,string>){if(controls)for(const [action,code] of Object.entries(controls))this.custom[code]=action;root.addEventListener('keydown',this.onDown);root.addEventListener('keyup',this.onUp);window.addEventListener('blur',this.reset);document.addEventListener('visibilitychange',this.reset);}
 private map(code:string){return this.custom[code]||({KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'jump',KeyW:'up',ArrowUp:'up',KeyS:'crouch',ArrowDown:'crouch',ShiftLeft:'run',ShiftRight:'run',KeyE:'interact',KeyF:'attack',KeyR:'rope',Escape:'pause'} as Record<string,string>)[code];}
 set(key:string,down:boolean){if(down){if(!this.held.has(key))this.pressed.add(key);this.held.add(key);}else this.held.delete(key);}
 take(key:string){const value=this.pressed.has(key);this.pressed.delete(key);return value;}
 clear(){this.reset();}
 destroy(){this.root.removeEventListener('keydown',this.onDown);this.root.removeEventListener('keyup',this.onUp);window.removeEventListener('blur',this.reset);document.removeEventListener('visibilitychange',this.reset);}
}
