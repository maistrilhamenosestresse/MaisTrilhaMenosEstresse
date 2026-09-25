// Synthesized ambience and foley: no external recordings or autoplay.
export class AudioSystem {
 private context?:AudioContext; private master?:GainNode; private ambience?:AudioBufferSourceNode;
 async start(volume:number) {
  if(!this.context){
   const ctx=this.context=new AudioContext(); this.master=ctx.createGain();this.master.connect(ctx.destination);
   const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const data=buffer.getChannelData(0);let last=0;
   for(let i=0;i<data.length;i++){last=(last+(Math.random()*2-1)*.035)/1.025;data[i]=last;}
   const source=this.ambience=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(this.master);source.start();
  }
  this.volume(volume);await this.context.resume();
 }
 volume(value:number){if(this.master)this.master.gain.value=Math.max(0,Math.min(1,value));}
 tone(kind:'step'|'water'|'lever'|'wolf'|'hurt'|'checkpoint'|'machine'|'heartbeat'|'door') {
  const ctx=this.context;if(!ctx||!this.master||ctx.state!=='running')return;
  const o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(this.master);
  const f={step:90,water:340,lever:220,wolf:170,hurt:60,checkpoint:660,machine:45,heartbeat:48,door:85}[kind];
  o.type=kind==='checkpoint'?'sine':'triangle';o.frequency.setValueAtTime(f,ctx.currentTime);o.frequency.exponentialRampToValueAtTime(f*.5,ctx.currentTime+.25);
  g.gain.setValueAtTime(.16,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.35);o.start();o.stop(ctx.currentTime+.36);
 }
 pause(){void this.context?.suspend();}
 resume(){void this.context?.resume();}
 destroy(){void this.context?.close();}
}
