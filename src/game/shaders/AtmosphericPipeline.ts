import * as Phaser from 'phaser';
const fragment=`precision mediump float;
uniform sampler2D uMainSampler;
uniform float clock;
uniform float corruption;
uniform float water;
uniform float ending;
varying vec2 outTexCoord;
void main(){
 vec2 uv=outTexCoord;
 float ripple=sin(uv.y*140.0+clock*2.0)*.0015;
 uv.x+=ripple*water*smoothstep(.80,1.0,uv.y);
 uv.x+=sin(uv.y*30.0+clock*2.7)*.0017*corruption;
 vec3 color=texture2D(uMainSampler,uv).rgb;
 float mist=(sin(uv.x*8.0+clock*.08)+sin(uv.x*17.0-clock*.13)+2.0)*.012;
 color+=vec3(.52,.68,.7)*mist*smoothstep(.2,.9,uv.y);
 float beam=pow(max(0.0,sin(uv.x*19.0+uv.y*1.7+clock*.07)),30.0)*.018;
 color+=vec3(.8,.88,.8)*beam;
 float vignette=1.0-smoothstep(.25,.73,distance(uv,vec2(.5)))*.48;
 color*=vignette;
 color+=vec3(.08,.015,0.0)*corruption*(.5+.5*sin(clock));
 color=mix(color,color*vec3(1.14,1.09,.91),ending);
 gl_FragColor=vec4(color,1.0);
}`;
export class AtmosphericPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
 corruption=0;water=0;ending=0;
 constructor(game:Phaser.Game){super({game,renderTarget:true,fragShader:fragment});}
 onPreRender(){this.set1f('clock',this.game.loop.time/1000);this.set1f('corruption',this.corruption);this.set1f('water',this.water);this.set1f('ending',this.ending);}
}
