// Dice that are alive inside: the eight you can win. They're painted like the others, and the rest happens in the light: clouds of noise that
// drift through the whole die, colored in four steps. The numbers stay as they are, so a roll is always easy to read.
import * as THREE from 'three';
import { still as lessMotion } from './comfort.js';
// c: from dark to bright. f: how fine, how twisted, how fast it rises, clouds (0) or veins (1). e: how much it shines by itself, how hard lightning strikes inside.
export const ALIVE = {
  vesuvius: { ink: '#fff2d8', glow: '#ff9a4a', line: 'rgba(14,3,0,.95)', q: .12, clear: .35, ro: .62, c: ['#070404', '#1d0805', '#ff3d06', '#ffd98a'], f: [2.1, 1.3, .07, 1], e: [1.9, 0] },
  lava: { ink: '#fff6dc', glow: '#ffd98a', line: 'rgba(60,8,0,.95)', clear: 1, ro: .2, c: ['#2a0300', '#c81f00', '#ff7a0a', '#ffe98f'], f: [1.7, 2.1, .16, 0], e: [.95, 0] },
  shipwreck: { ink: '#ffffff', glow: '#bff7ff', line: 'rgba(0,24,30,.95)', clear: 1, ro: .08, c: ['#01131a', '#07424c', '#1f8f8e', '#e2fff6'], f: [1.9, 2, .1, .45], e: [.34, 1.1] },
  moonlight: { ink: '#ffffff', glow: '#dfeaff', line: 'rgba(8,16,32,.95)', clear: 1, ro: .1, c: ['#081120', '#24405f', '#86a9c6', '#ffffff'], f: [1.8, 1.7, .06, .6], e: [.3, 0] },
  twilight: { ink: '#fff3d2', glow: '#ffd08a', line: 'rgba(30,4,20,.95)', clear: 1, ro: .12, c: ['#0e2a33', '#3d0b24', '#e8341a', '#ffcf55'], f: [1.5, 2.3, .07, 0], e: [.55, 0] },
  stormplains: { ink: '#ffffff', glow: '#d5ecff', line: 'rgba(6,12,20,.95)', clear: 1, ro: .14, c: ['#0a0f16', '#263849', '#6d8798', '#dcebf4'], f: [1.6, 1.9, .09, 0], e: [.12, 2.4] },
  stormdragon: { ink: '#ffcf6a', glow: '#8a5a10', line: 'rgba(12,6,2,.95)', inkMetal: 1, rim: '#d9a94a', clear: .8, ro: .2, c: ['#0f0c0a', '#4a3d31', '#cbb893', '#fff8e6'], f: [1.35, 3, .05, 0], e: [.05, 0] },
  islandofthedead: { ink: '#f1fff9', glow: '#a8ffe2', line: 'rgba(0,20,16,.95)', clear: 1, ro: .1, c: ['#010707', '#03241f', '#0fb98c', '#d2fff0'], f: [1.9, 1.6, .34, 0], e: [1, 0] },
};
const NOISE3 = `float dh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float dn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float strike(float t){float k=floor(t/3.4),x=t-k*3.4-dh(vec3(k,3.,1.))*1.8-.2;return x<0.?0.:exp(-x*7.)+(x>.3?.8*exp(-(x-.3)*5.):0.);}
vec3 inside(vec3 o,float t){vec3 q=o*uF.x+20.,w=vec3(dn(q*.9+vec3(0.,-t*.25,t*.1)),dn(q*.9+vec3(5.2,t*.2,1.3)),dn(q*.9+vec3(t*.15,9.1,3.7)))-.5;q+=w*uF.y;q.y-=t*uF.z*2.4;float n=dn(q)*.58+dn(q*2.1+5.)*.28+dn(q*4.3+9.)*.14,k=mix(smoothstep(.26,.76,n),1.-smoothstep(0.,.085,abs(n-.5)),uF.w);
vec3 c=mix(mix(mix(uC0,uC1,smoothstep(0.,.42,k)),uC2,smoothstep(.36,.72,k)),uC3,smoothstep(.72,1.,k));return c+uC3*strike(t)*uE.y*smoothstep(.42,.72,dn(o*1.7+floor(t/3.4)*3.+20.));}`;
// Adds it to the shader of a painted die. The middle of each face stays calmer, so the number stands out.
export function enliven(m, id) {
  const A = ALIVE[id], C = A.c.map(c => new THREE.Color(c)), still = lessMotion(), U = { uDT: { value: 4 }, uF: { value: new THREE.Vector4(...A.f) }, uE: { value: new THREE.Vector2(...A.e) }, uQ: { value: A.q ?? .55 }, ...Object.fromEntries(C.map((c, i) => ['uC' + i, { value: c }])) }, was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = `varying vec3 vO;uniform vec4 uF;uniform vec2 uE;uniform float uDT,uQ;uniform vec3 uC0,uC1,uC2,uC3;\n${NOISE3}\n` + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat inked=1.-smoothstep(.14,.26,texture2D(roughnessMap,vRoughnessMapUv).r);vec3 alive=inside(vO,uDT)*mix(uQ,1.,smoothstep(.16,.36,length(fract(vRoughnessMapUv*vec2(5.,4.))-vec2(.5,.36))));diffuseColor.rgb=mix(alive,diffuseColor.rgb,inked);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance=mix(alive*uE.x,totalEmissiveRadiance,inked);');
  }; m.customProgramCacheKey = () => 'alive'; m.userData.tick = () => { U.uDT.value = still ? 4 : performance.now() / 1000 % 4000 + 4; }; return m;
}
