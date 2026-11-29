// Synthesized ambience and foley: no external recordings or autoplay.
export class AudioSystem {
 private context?:AudioContext; private master?:GainNode; private ambience?:AudioBufferSourceNode;private layers:AudioScheduledSourceNode[]=[];private music?:HTMLAudioElement;private phaseAmbience?:HTMLAudioElement;private masterVolume=.7;private musicVolume=.34;private phaseAmbienceVolume=.45;
 async start(volume:number) {
  if(!this.context){
   const ctx=this.context=new AudioContext(); this.master=ctx.createGain();this.master.connect(ctx.destination);
   const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const data=buffer.getChannelData(0);let last=0;
   for(let i=0;i<data.length;i++){last=(last+(Math.random()*2-1)*.035)/1.025;data[i]=last;}
   const wind=ctx.createBiquadFilter();wind.type='lowpass';wind.frequency.value=520;const windGain=ctx.createGain();windGain.gain.value=.32;const source=this.ambience=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(wind).connect(windGain).connect(this.master);source.start();this.layers.push(source);
   const rainBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),rain=rainBuffer.getChannelData(0);for(let i=0;i<rain.length;i++)rain[i]=(Math.random()*2-1)*(Math.random()>.985?.75:.055);const rainSource=ctx.createBufferSource();rainSource.buffer=rainBuffer;rainSource.loop=true;const rainFilter=ctx.createBiquadFilter();rainFilter.type='highpass';rainFilter.frequency.value=2100;const rainGain=ctx.createGain();rainGain.gain.value=.09;rainSource.connect(rainFilter).connect(rainGain).connect(this.master);rainSource.start();this.layers.push(rainSource);
   const drone=ctx.createOscillator(),droneGain=ctx.createGain();drone.type='sine';drone.frequency.value=43;droneGain.gain.value=.025;drone.connect(droneGain).connect(this.master);drone.start();this.layers.push(drone);
  }
  this.volume(volume);await this.context.resume();void this.music?.play().catch(()=>{});void this.phaseAmbience?.play().catch(()=>{});
 }
 volume(value:number){this.masterVolume=Math.max(0,Math.min(1,value));if(this.master)this.master.gain.value=this.masterVolume;if(this.music)this.music.volume=this.masterVolume*this.musicVolume;if(this.phaseAmbience)this.phaseAmbience.volume=this.masterVolume*this.phaseAmbienceVolume;}
 phase(musicUrl:string,musicVolume:number,ambientUrl:string,ambientVolume:number){this.musicVolume=Math.max(0,Math.min(1,musicVolume));this.phaseAmbienceVolume=Math.max(0,Math.min(1,ambientVolume));this.music=this.replaceTrack(this.music,musicUrl,this.musicVolume);this.phaseAmbience=this.replaceTrack(this.phaseAmbience,ambientUrl,this.phaseAmbienceVolume);}
 private replaceTrack(current:HTMLAudioElement|undefined,url:string,volume:number){const resolved=url?new URL(url,location.href).href:'';if(current?.src===resolved){current.volume=this.masterVolume*volume;void current.play().catch(()=>{});return current}current?.pause();if(!url)return undefined;const audio=new Audio(url);audio.loop=true;audio.preload='auto';audio.crossOrigin='anonymous';audio.volume=this.masterVolume*volume;void audio.play().catch(()=>{});return audio;}
 tone(kind:'step'|'water'|'lever'|'wolf'|'hurt'|'checkpoint'|'machine'|'heartbeat'|'door') {
  const ctx=this.context;if(!ctx||!this.master||ctx.state!=='running')return;
  const o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(this.master);
  const f={step:90,water:340,lever:220,wolf:170,hurt:60,checkpoint:660,machine:45,heartbeat:48,door:85}[kind];
  o.type=kind==='checkpoint'?'sine':kind==='wolf'?'sawtooth':'triangle';o.frequency.setValueAtTime(kind==='wolf'?120:f,ctx.currentTime);o.frequency.exponentialRampToValueAtTime(kind==='wolf'?260:f*.5,ctx.currentTime+(kind==='wolf'?.7:.25));
  g.gain.setValueAtTime(kind==='wolf'?.11:.16,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+(kind==='wolf'?.9:.35));o.start();o.stop(ctx.currentTime+(kind==='wolf'?.92:.36));
 }
 pause(){void this.context?.suspend();this.music?.pause();this.phaseAmbience?.pause();}
 resume(){void this.context?.resume();void this.music?.play().catch(()=>{});void this.phaseAmbience?.play().catch(()=>{});}
 destroy(){for(const source of this.layers)try{source.stop()}catch{}this.layers=[];this.music?.pause();this.phaseAmbience?.pause();this.music=undefined;this.phaseAmbience=undefined;void this.context?.close();}
}
