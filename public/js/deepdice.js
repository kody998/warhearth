// Dice with somebody in them. Each is a shell of glass, and behind it there's a real little room: every point you see is looked up along the
// line of sight, bent by the glass, so it moves against the numbers as the die turns. Whoever lives there keeps facing you while the die
// tumbles around them, swings about when it hits something, and has an opinion about a 20 and a 1.
import * as THREE from 'three';
import { still } from './comfort.js';
// How each is painted on the outside: numbers, their glow, their dark outline, and the metal along the edges. q: how dark it gets behind a number.
export const ROOMS = {
  clockwork: { ink: '#fff6df', glow: '#7a4a12', line: 'rgba(24,10,0,1)', rim: '#e0a94e', q: .34, back: ['#1c0f06', '#a8702c'] },
  grove: { ink: '#fffbe6', glow: '#5a3a08', line: 'rgba(30,14,0,1)', rim: '#8a6a34', q: .42, back: ['#1d0f02', '#c77a14'] },
  kraken: { ink: '#f4ffff', glow: '#0f5a66', line: 'rgba(0,16,24,1)', rim: '#5f9c8c', q: .4, back: ['#00121c', '#0f7f92'] },
  boneyard: { ink: '#f2fff4', glow: '#0c6a3c', line: 'rgba(0,14,8,1)', rim: '#cfc6a6', q: .4, back: ['#020a07', '#1c6a46'] },
  stars: { ink: '#ffffff', glow: '#3a2a8a', line: 'rgba(4,2,20,1)', rim: '#b9c2e6', q: .45, back: ['#02020c', '#2a1f6a'] },
  dragon: { ink: '#fff4d6', glow: '#8a2c04', line: 'rgba(26,4,0,1)', rim: '#e2a640', q: .36, back: ['#120302', '#9a2808'] },
};
const COMMON = `varying vec3 vO,vE,vN0,vX,vY,vZ,vU;uniform float uDT,uQ,uSp;uniform vec3 uTi,uB0,uB1;uniform vec4 uMd;
#define hi uMd.x
#define lo uMd.y
#define bump uMd.z
const vec3 LI=vec3(-.47,.66,.58);
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return n3(p)*.55+n3(p*2.1+7.)*.29+n3(p*4.3+3.)*.16;}
mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.))-r;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
vec2 ball(vec3 o,vec3 d,float r){float b=dot(o,d),h=b*b-dot(o,o)+r*r;return h<0.?vec2(-1.,h):vec2(-b-sqrt(h),h);}
// Fire and mist: a few looks along the line.
vec3 flame(vec3 o,vec3 d,float far,vec3 a,vec3 b,float up,float amt){vec3 g=vec3(0.);for(int i=0;i<6;i++){vec3 p=o+d*far*(float(i)+.5)/6.;float n=f3(vec3(p.x*3.4,p.y*2.4-uDT*up,p.z*3.4)),k=smoothstep(.46,.86,n+.16*(-p.y))*amt;g+=mix(a,b,clamp(k*1.3,0.,1.))*k*k;}return g*far*.5;}
float spark(vec3 o,vec3 d,vec3 c,float r){vec3 q=c-o;float l=length(q-d*max(dot(q,d),0.));return r*r/(l*l+r*r*.25);}
`;
// Looks up the nearest thing along the line, and how close it came to one: the edge stays smooth.
const MARCH = `vec4 walk(vec3 o,vec3 d,float a,float far){float t=a,near=1.,tn=a;for(int i=0;i<STEPS;i++){float s=solid3(o+d*t);if(s<near){near=s;tn=t;}if(s<.0025||t>far)break;t+=s*PACE;}return vec4(tn,1.-smoothstep(.002,.002+uPx,near),t,near);}
vec3 nor(vec3 p){vec2 e=vec2(.006,-.006);return normalize(e.xyy*solid3(p+e.xyy)+e.yyx*solid3(p+e.yyx)+e.yxy*solid3(p+e.yxy)+e.xxx*solid3(p+e.xxx));}
`;
// vec4 room(where the line enters, its direction, how far it goes, light in the air): what it meets, and how much of it.
const SCENE = {
  dragon: `vec4 room(vec3 o,vec3 d,float far,out vec3 g){
  g=flame(o,d,far,vec3(.9,.10,.01),vec3(3.2,1.3,.25),.55,.55+hi*.45+bump*.5)*(1.-lo*.8);vec2 b=ball(o,d,.6);if(b.y<0.)return vec4(0.);vec3 p=(o+d*max(b.x,0.))/.6;
  float bl=pow(max(0.,1.-abs(fract(uDT*.17)-.5)*26.),1.),op=mix(.58,.86,hi)*(1.-.92*max(bl,lo))+.04*sin(uDT*.8),lid=abs(p.y+.03-p.x*p.x*.06)-op*sqrt(max(0.,1.-p.x*p.x*1.22));
  vec3 q=p;q.xz*=ro(.34*sin(uDT*.6)*smoothstep(.1,.5,sin(uDT*.23))+uTi.y*.5);q.yz*=ro(.16*sin(uDT*.43)+uTi.x*.5);
  // the eye has depth: the iris lies behind a clear dome
  vec3 e=refract(d,p,.8);vec3 w=q+e*max(0.,(q.z-.66)/max(.2,-e.z));float R=length(w.xy),a=atan(w.y,w.x),pu=mix(.15,.055,hi)+.02*sin(uDT*1.7);
  float fib=n3(vec3(a*9.,R*5.,1.))*.6+n3(vec3(a*23.,R*9.,4.))*.4,slit=abs(w.x)-pu*(1.-pow(abs(w.y)/.56,2.)),ir=smoothstep(.66,.58,R);
  vec3 c=mix(vec3(2.3,1.15,.12),vec3(1.1,.09,.01),smoothstep(.12,.6,R+fib*.16-.08))*(.35+1.1*fib);c=mix(c,vec3(3.2,2.2,.5)*(.5+fib),smoothstep(.13,.0,slit)*.75);c*=1.+hi*.9;c=mix(vec3(.20,.05,.03)*(.5+fib*.6),c,ir);c*=smoothstep(.0,.035,slit);c*=.35+.65*smoothstep(0.,.3,-lid);
  c+=pow(max(dot(reflect(d,p),LI),0.),90.)*3.+.25*pow(max(dot(reflect(d,p),normalize(vec3(.6,-.2,.7))),0.),14.);
  // scales round it
  vec2 s=vec2(atan(p.x,p.z)*5.2,p.y*6.6);s.x+=.5*mod(floor(s.y),2.);vec2 f=fract(s)-.5,id=floor(s);float se=length(f*vec2(1.,1.15)+vec2(0.,.12*sign(p.y))),h1=h31(vec3(id,2.));vec3 n=normalize(p+vec3(f.x*.9,f.y*.9+.3*sign(p.y),0.)*smoothstep(.1,.6,se));
  vec3 k=mix(vec3(.30,.03,.02),vec3(.62,.10,.03),h1)*(.14+1.05*max(dot(n,LI),0.))+vec3(1.,.55,.3)*pow(max(dot(reflect(d,n),LI),0.),18.)*.55;k*=smoothstep(.66,.44,se)*.85+.15;k+=vec3(1.5,.42,.06)*smoothstep(.10,.0,lid)*(.35+hi)*(1.-lo);k*=.5+.5*smoothstep(0.,.05,lid);
  return vec4(mix(c,k,smoothstep(-uPx,uPx,lid)),smoothstep(0.,.05,b.y));}`,
  kraken: `#define PACE .62
  float gA;float solid3(vec3 p){float t=uDT*1.15;p.xy*=ro(.25*sin(t*.3)+uTi.z*.6);p.y+=.05*sin(t*.8);vec3 m=p-vec3(0.,.20+.02*sin(t*1.6),-.02);float br=1.+.05*sin(t*1.6),b=(length(m/vec3(.20*br,.27,.2*br))-1.)*.19;b+=(n3(m*16.)-.5)*.022;b=smin(b,length(p-vec3(0.,-.02,.02))-.15,.1);vec3 e=vec3(abs(p.x),p.yz);b=smin(b,length(e-vec3(.13,.03,.09))-.052,.03);
  vec3 q=p-vec3(0.,-.08,0.);float r=length(q.xy)+1e-4,a=atan(q.y,q.x)+.52,w=1.0472,i=floor(a/w),c=(i+.5)*w,rr=1.+.14*hi;i=mod(i,6.);float wig=(.42-.12*hi)*sin(r*8.-t*2.2+i*1.9)*smoothstep(.1,.45,r),da=a-c-wig,z=.13*sin(r*6.5+t*1.5+i*2.3)*smoothstep(.1,.5,r)+.04,th=.078*(1.-r/(.70*rr));gA=da;
  float arm=length(vec2(r*sin(clamp(da,-1.4,1.4)),q.z-z))-max(th,.004);arm=max(arm,r-.68*rr);return smin(b,arm,.07);}
  MARCHER
  vec4 room(vec3 o,vec3 d,float far,out vec3 g){
  g=vec3(0.);vec3 U=normalize(vU+vec3(uTi.z,0.,-uTi.x)*.55);float lv=.36,a0=dot(o,U)-lv,dn=dot(d,U);vec2 wv=o.xz*6.;float ts=-a0/(abs(dn)<1e-3?1e-3:dn),air=step(0.,a0),start=air*max(ts,0.);vec3 top=vec3(0.);float ta=0.;
  if(ts>0.&&ts<far){vec3 p=o+d*ts;float n1=n3(vec3(p*7.+uDT*.6)),n2=n3(vec3(p*7.-uDT*.5)+9.);vec3 n=normalize(U+vec3(n1-.5,0.,n2-.5)*(.5+bump));float fr=pow(1.-abs(dot(d,n)),3.);ta=.03+.6*fr;top=mix(vec3(.12,.55,.62),vec3(1.2,1.6,1.6),pow(max(dot(reflect(d,n),LI),0.),24.))+.2*smoothstep(.62,.8,n1);float foam=smoothstep(.055,.0,far-ts)*.8;top=mix(top,vec3(.9,1.1,1.1),foam);ta=max(ta,foam);}
  if(air>.5&&(ts<0.||ts>far))return vec4(0.);float end=air<.5&&ts>0.&&dn>0.?min(far,ts):far;vec4 w=walk(o,d,start,end);vec3 deep=mix(vec3(.0,.020,.042),vec3(.01,.13,.18),.5+.5*d.y+.2*n3(o*3.+uDT*.2));vec3 c=deep;
  for(int i=0;i<4;i++){vec3 p=o+d*(start+(end-start)*(float(i)+.5)/4.);float k=abs(n3(vec3(p.xy*5.+p.z*2.,uDT*.5))-.5);g+=vec3(.05,.34,.36)*smoothstep(.09,.0,k)*.15*(1.-lo);}
  if(w.y>.0){vec3 p=o+d*w.x,n=nor(p);float sp=n3(p*15.);vec3 f=mix(vec3(.52,.05,.12),vec3(1.05,.30,.20),smoothstep(.35,.75,sp)),e=vec3(abs(p.x),p.yz);f=f*(.16+1.1*max(dot(n,LI),0.))+vec3(.10,.55,.6)*pow(1.-max(dot(n,-d),0.),2.5)*.7+vec3(1.)*pow(max(dot(reflect(d,n),LI),0.),26.)*.5;float r=length(p.xy+vec2(0.,.08));solid3(p);f=mix(f,vec3(.95,.62,.56)*(.4+.7*max(n.z,0.)),smoothstep(.55,.9,sin(r*62.)*.5+.5)*smoothstep(.24,.3,r)*smoothstep(.0,.18,abs(gA))*.75);
   vec3 q=p;q.xy*=ro(.25*sin(uDT*1.15*.3)+uTi.z*.6);q.y+=.05*sin(uDT*.92);vec3 ey=vec3(abs(q.x),q.yz)-vec3(.145,.035,.125);float ed=length(ey);f=mix(f,mix(vec3(1.8,1.3,.3),vec3(.02),smoothstep(.014,.008,abs(ey.y)))*(1.+2.*hi),smoothstep(.042,.034,ed));f+=vec3(.1,1.8,1.6)*hi*smoothstep(.7,1.,sin(r*40.-uDT*9.))*smoothstep(.1,.3,r);
   float fog=exp(-(w.x-start)*.62);c=mix(deep,f,fog*w.y);}
  for(int i=0;i<5;i++){float k=float(i),s=fract(uDT*(.13+.03*k)+k*.37);vec3 b=vec3(sin(k*2.4)*.4+.03*sin(uDT*3.+k),-.6+s*.95,cos(k*3.1)*.3);vec3 q=b-o;float l=length(q-d*dot(q,d)),r=.016+.006*mod(k,3.);g+=vec3(.5,1.,1.)*(smoothstep(r,r*.7,l)*smoothstep(r*.45,r*.95,l)*.9+smoothstep(r*.35,0.,length(q-d*dot(q,d)-vec3(-.3,.4,0.)*r)));}
  float ink=lo*smoothstep(.25,.8,f3(vec3(o.xy*2.6+d.xy,uDT*.25))+.25);c=mix(c,vec3(.004,.004,.012),ink);g*=1.-ink;c=mix(c,top,ta);return vec4(c,1.);}`,
  clockwork: `float gear(vec2 p,float R,float N,float a,float S){float r=length(p),h=atan(p.y,p.x)+a,k=clamp(cos(h*N)*2.1,-1.,1.)*.5+.5,o=r-R*(.84+.16*k),sp=abs(sin(h*S*.5))*r-R*.085,ho=max(max(R*.30-r,r-R*.66),-sp);return max(max(o,-ho),R*.07-r);}
  void cog(inout vec4 c,inout float best,vec3 o,vec3 d,vec3 at,float R,float N,float a,float S,vec3 m,float th){if(d.z>-.08)return;for(int i=0;i<4;i++){float z=at.z-th*float(i)/3.,t=(z-o.z)/d.z;if(t<0.||t>best)continue;vec2 p=(o+d*t).xy-at.xy;if(dot(p,p)>R*R*1.02)return;float s=gear(p,R,N,a,S),v=smoothstep(uPx,-uPx*.4,s);if(v>.02){vec3 n;if(i==0){vec2 e=vec2(.006,0.);vec2 gr=vec2(gear(p+e,R,N,a,S)-s,gear(p+e.yx,R,N,a,S)-s)/.006;n=normalize(vec3(gr*smoothstep(-.03,-.006,s)*.9,1.));}else{vec2 e=vec2(.006,0.);n=normalize(vec3(vec2(gear(p+e,R,N,a,S)-s,gear(p+e.yx,R,N,a,S)-s)/.006,.1));}
   float ang=atan(p.y,p.x),br=.82+.18*sin(length(p)*420.+n3(vec3(p*30.,1.))*3.),sw=pow(.5+.5*cos(2.*(ang-.9)),3.);vec3 q=m*(.13+.75*max(dot(n,LI),0.)+(i==0?.55*sw*br:.1))+(m*.5+.5)*pow(max(dot(reflect(d,n),LI),0.),22.)*.9;if(i>0)q*=.55-.1*float(i);float hub=length(p)-R*.2;if(i==0)q=mix(q,mix(vec3(1.3,.06,.10),vec3(2.2,.6,.6),smoothstep(.02,-.01,length(p-vec2(-.01,.012))))*(.8+hi),smoothstep(.0,-.004,length(p)-min(R*.13,.035)));
   c.rgb=mix(c.rgb,q,v*(1.-0.));c.a=max(c.a,v);if(v>.6)best=t;return;}}}
  vec4 room(vec3 o,vec3 d,float far,out vec3 g){
  g=vec3(1.5,.75,.2)*(hi*.22+bump*.15)*smoothstep(.7,.0,length(o.xy+d.xy*.6));vec4 c=vec4(0.);float b=far;vec3 BR=vec3(1.05,.66,.24),CO=vec3(1.,.40,.20),ST=vec3(.62,.68,.78),T=vec3(uTi.y,-uTi.x,0.)*.14;float a=uSp;
  cog(c,b,o,d,vec3(.06,-.05,-.36)+T*-1.,.50,26.,-a*.35,6.,CO*.62,.07);cog(c,b,o,d,vec3(-.36,.28,-.2),.22,12.,a*1.1,4.,ST*.8,.06);cog(c,b,o,d,vec3(.38,.27,-.16),.23,12.,-a*1.05+.2,5.,BR*.85,.06);cog(c,b,o,d,vec3(.27,-.36,-.10),.24,13.,a*.9,4.,ST*.75,.06);
  cog(c,b,o,d,vec3(-.17,-.13,.08)+T,.33,18.,-a*.6,5.,BR,.07);cog(c,b,o,d,vec3(.262,.083,.08)+T,.17,9.,a*1.2+.17,4.,CO,.07);cog(c,b,o,d,vec3(-.02,.36,.14)+T,.13,7.,a*1.7,3.,ST,.05);
  // the hands, over the big wheel
  if(d.z<-.08){float t=(.24-o.z)/d.z;if(t>0.){vec2 p=(o+d*t).xy-vec2(-.17,-.13)-T.xy*1.6;float s=1.;for(int i=0;i<2;i++){vec2 q=p*ro(i==0?-a*.25:-a*.021);float L=i==0?.29:.19,w=mix(.020,.004,clamp(q.y/L,0.,1.))*(1.+float(i)*.5);s=min(s,max(abs(q.x)-w,max(-q.y-.06,q.y-L)));}s=min(s,length(p)-.032);float v=smoothstep(uPx,-uPx*.4,s);vec3 h=mix(vec3(.05,.06,.12),vec3(.9,1.1,1.8),pow(.5+.5*cos(2.*(atan(p.y,p.x)-a*.1)),6.)*.6);h=mix(h,BR*1.2,smoothstep(.0,-.006,length(p)-.03));c.rgb=mix(c.rgb*(1.-.45*smoothstep(.03,.0,length(p-vec2(.02,-.03))-.03)),h,v);c.a=max(c.a,v);}}
  return c;}`,
  grove: `#define PACE .8
  float gL;float solid3(vec3 p){float gr=max(p.y+.44+.10*length(p.xz)+(n3(p*9.)-.5)*.05,length(p-vec3(0.,.15,0.))-.86);vec3 q=p-vec3(0.,-.48,0.);float sw=.035*sin(uDT*.9)+uTi.z*.16,d=1e3,s=1.,w=.055,L=.27;q.xz*=ro(.5+uDT*.06);q.x+=.05*sin(q.y*9.);
  for(int i=0;i<5;i++){d=smin(d,cap(q,vec3(0.),vec3(0.,L,0.),w*(1.-.25*clamp(q.y/L,0.,1.)))/s,.02/s);q.y-=L*.96;q.xz*=ro(1.9);q.x=abs(q.x);q.xy*=ro(.62+sw+float(i)*.03);q*=1.38;s*=1.38;if(i==0){w*=1.05;}}
  float lf=(length(q-vec3(0.,.10,0.))-(.34+.06*hi)*(1.-.45*lo))/s;lf+=(n3(p*30.)-.5)*.060;gL=lf<min(d,gr)?1.:gr<d?2.:0.;return min(min(d,gr),lf);}
  MARCHER
  vec4 room(vec3 o,vec3 d,float far,out vec3 g){
  g=vec3(0.);vec4 w=walk(o,d,0.,far);vec3 c=vec3(0.);if(w.y>0.){vec3 p=o+d*w.x;solid3(p);float k=gL;vec3 n=nor(p);float v=n3(p*13.+2.),v2=n3(p*40.);vec3 m=k<.5?mix(vec3(.16,.08,.035),vec3(.36,.21,.10),n3(vec3(p.x*40.,p.y*9.,p.z*40.))):k>1.5?mix(vec3(.05,.13,.02),vec3(.20,.30,.05),v2):mix(mix(vec3(.06,.24,.03),vec3(.42,.60,.08),v*.7+v2*.4),mix(vec3(1.,.34,.52),vec3(1.5,1.05,1.15),v*.6+v2*.5),clamp(hi*1.4*smoothstep(.1,.5,v2+hi*.6),0.,1.));if(k>.5&&k<1.5)m=mix(m,vec3(.24,.11,.03)*(.5+v2),lo);
   float li=max(dot(n,LI),0.),ao=clamp(solid3(p+n*.07)/.07,.25,1.);c=m*(.20+1.25*li)*ao+m*vec3(1.2,.8,.2)*pow(1.-max(dot(n,-d),0.),2.)*.7;c=mix(c,vec3(.55,.24,.03),1.-exp(-w.x*.42));}
  for(int i=0;i<7;i++){float k=float(i);vec3 b=vec3(.48*sin(uDT*.31+k*2.1),.28*sin(uDT*.47+k*1.3)+.04,.42*cos(uDT*.27+k*1.7));g+=mix(vec3(1.3,1.1,.25),vec3(1.6,.7,.9),hi)*spark(o,d,b,.010+.006*hi)*(.3+.7*pow(.5+.5*sin(uDT*2.+k*3.),2.))*(1.-lo)*.55;}
  if(lo>.02||hi>.02)for(int i=0;i<6;i++){float k=float(i),s=fract(uDT*.22+k*.173);vec3 b=vec3(.34*sin(k*2.6+s*5.),.34-s*.8,.3*cos(k*1.9+s*4.));g+=mix(vec3(.5,.22,.04),vec3(1.4,.55,.75),hi)*smoothstep(.022,.012,length((b-o)-d*dot(b-o,d)))*max(lo,hi)*.8;}
  float bu=0.;for(int i=0;i<4;i++){float k=float(i);vec3 b=vec3(.42*sin(k*4.1+1.),.36*cos(k*2.7),.45*sin(k*1.9)),q=b-o;float l=length(q-d*dot(q,d)),r=.018+.008*mod(k,2.);bu+=smoothstep(r,r*.75,l)*smoothstep(r*.4,r*.95,l);}g+=vec3(1.5,1.,.4)*bu*.35;
  return vec4(c,w.y);}`,
  boneyard: `#define PACE .85
  float solid3(vec3 p){p/=1.22;p.y-=.02;p.yz*=ro(-.10+uTi.x*.5+.04*sin(uDT*.7));p.xz*=ro(uTi.y*.6+.22*sin(uDT*.5));float jo=.10+.05*sin(uDT*1.3)+hi*(.34+.10*sin(uDT*17.))+bump*.2;vec3 a=vec3(abs(p.x),p.yz);
  float d=(length((p-vec3(0.,.135,-.05))/vec3(.30,.285,.35))-1.)*.285;d=smin(d,box(p-vec3(0.,-.085,.13),vec3(.125,.13,.10),.06),.11);d=smin(d,length((a-vec3(.17,-.055,.15))*vec3(1.,1.7,.8))-.062,.05);d=smin(d,length((a-vec3(.105,.095,.25))*vec3(.62,1.7,1.))-.05,.05);
  d=smax(d,-(length((a-vec3(.115,.025,.285))*vec3(1.,1.08,.7))-.080),.03);float no=max(abs(p.x)*1.25+(p.y+.055)*.72-.030,-(p.y+.125));d=smax(d,-max(no,.20-p.z),.015);d=smax(d,-(length((a-vec3(.27,.06,.0))*vec3(1.6,1.,.8))-.08),.06);
  vec3 t=p-vec3(0.,-.205,0.);float tx=(fract(p.x/.036+.5)-.5)*.036,cz=.215-p.x*p.x*3.2;float te=box(vec3(tx,t.y,p.z-cz),vec3(.0155,.034,.018),.011);d=min(d,max(te,abs(p.x)-.10));
  vec3 j=p-vec3(0.,-.07,-.02);j.yz*=ro(jo);vec3 ja=vec3(abs(j.x),j.yz);float ch=box(j-vec3(0.,-.245,.185-j.x*j.x*3.),vec3(.105,.040,.040),.034);ch=smin(ch,cap(ja,vec3(.10,-.235,.14),vec3(.165,-.16,.0),.030),.04);ch=smin(ch,cap(ja,vec3(.165,-.16,.0),vec3(.165,.0,-.01),.024),.04);float jz=.205-j.x*j.x*3.2;ch=min(ch,max(box(vec3((fract(j.x/.033+.5)-.5)*.033,j.y+.192,j.z-jz),vec3(.0145,.028,.015),.010),abs(j.x)-.085));
  return min(d,ch)*1.22;}
  MARCHER
  vec4 room(vec3 o,vec3 d,float far,out vec3 g){
  vec3 f=flame(o,d,far,vec3(.02,.55,.22),vec3(.7,3.,1.5),.8,.62+hi*.45+bump*.5)*(1.-lo*.85);vec4 w=walk(o,d,0.,far);vec3 c=vec3(0.);g=f;
  vec3 e=vec3(.14,.03,.25);vec2 yy=vec2(uTi.y*.6+.22*sin(uDT*.5),0.);vec3 e1=e,e2=e*vec3(-1.,1.,1.);e1.xz*=ro(-yy.x);e2.xz*=ro(-yy.x);float lit=(1.-lo)*(.75+.25*sin(uDT*5.+sin(uDT*13.)))*(1.+1.8*hi);
  if(w.y>0.){vec3 p=o+d*w.x,n=nor(p);float v=f3(p*9.),ao=clamp(solid3(p+n*.06)/.06,.1,1.);vec3 m=mix(vec3(.52,.46,.32),vec3(.92,.88,.70),v);m*=1.-.55*smoothstep(.025,.0,abs(n3(p*6.+4.)-.5))*.7;c=m*(.07+1.05*max(dot(n,LI),0.))*(.35+.65*ao)+m*vec3(.1,1.,.5)*(.30*max(-n.y,0.)+.55*pow(1.-max(dot(n,-d),0.),2.))*(1.-lo*.7);float q=min(length(p-e1),length(p-e2));c+=vec3(.10,1.3,.6)*lit*exp(-q*q*130.)*1.1;c+=vec3(.25,.3,.25)*pow(max(dot(reflect(d,n),LI),0.),24.);g*=mix(1.,.16,w.y);}
  g+=(vec3(.35,2.6,1.2)*(spark(o,d,e1,.022)+spark(o,d,e2,.022)))*lit*.36;return vec4(c,w.y);}`,
  stars: `vec3 sky(vec3 d){vec3 c=vec3(0.);float n=f3(d*2.6+3.),m=f3(d*4.5+11.);c+=mix(vec3(.05,.02,.20),vec3(.50,.10,.42),m)*smoothstep(.42,.78,n)*1.1+vec3(.02,.12,.30)*smoothstep(.5,.8,m)*.8;for(int i=0;i<3;i++){float s=14.+float(i)*13.;vec3 q=d*s+float(i)*7.,k=floor(q);float h=h31(k);vec3 f=fract(q)-.5-(vec3(h31(k+3.),h31(k+5.),h31(k+9.))-.5)*.6;c+=mix(vec3(1.,.8,.6),vec3(.7,.85,1.),h31(k+1.))*step(.78,h)*smoothstep(.16-.02*float(i),.0,length(f))*(.6+.6*sin(uDT*2.+h*60.));}return c;}
  vec4 disc(vec3 o,vec3 d,vec3 n,float a,float b,out float t){t=-dot(o,n)/dot(d,n);if(t<0.)return vec4(0.);vec3 p=o+d*t;float r=length(p),k=(r-a)/(b-a);if(k<0.||k>1.)return vec4(0.);float x=n3(vec3(k*26.,1.,2.))*.6+n3(vec3(k*70.,4.,2.))*.4;return vec4(mix(vec3(.55,.42,.30),vec3(1.05,.92,.72),x),smoothstep(0.,.05,k)*smoothstep(1.,.93,k)*smoothstep(.22,.42,x)*(1.-.85*smoothstep(.03,.0,abs(k-.62))));}
  vec4 room(vec3 o,vec3 d,float far,out vec3 g){
  float T=uDT*.25;vec3 n=normalize(vec3(.34+uTi.z*.6,.86,.44+uTi.x*.5)),S=normalize(vec3(-.75,.35,.62)),e=d;float im=length(o-d*dot(o,d));if(lo>.3)e=normalize(d-(o-d*dot(o,d))*.11*lo/(im*im+.02));g=vec3(0.);vec3 c=sky(normalize(e+vec3(uTi.y,uTi.x,0.)*.08));
  float R=mix(.34,.25,lo);vec2 b=ball(o,d,R);float tr;vec4 ri=disc(o,lo>.3?e:d,n,mix(.43,.31,lo),.70,tr);vec3 rp=o+d*tr;if(lo>.02){float an=atan(rp.z,rp.x),q=n3(vec3(length(rp)*18.,cos(an-uDT*2.5)*3.,sin(an-uDT*2.5)*3.));ri=mix(ri,vec4(mix(vec3(2.6,.9,.2),vec3(3.,2.3,1.5),q)*(.3+q),.9*smoothstep(.70,.45,length(rp))),lo);}else ri.rgb*=.25+.75*smoothstep(-.1,.12,length(cross(rp,S))-R+step(0.,dot(rp,S))*9.);
  float tp=1e3;if(b.y>0.){tp=max(b.x,0.);vec3 p=(o+d*tp)/R,q=p;q.xy*=ro(-.36);q.xz*=ro(T);float w=f3(vec3(q.x*2.2,q.y*9.,q.z*2.2)),z=q.y*7.+w*2.2;vec3 m=mix(vec3(.72,.36,.17),vec3(1.05,.82,.55),.5+.5*sin(z));m=mix(m,vec3(.42,.16,.12),smoothstep(.6,1.,sin(z*.53+2.)));m=mix(m,vec3(1.1,.35,.18),smoothstep(.30,.2,length((q-normalize(vec3(.5,-.28,.8)))*vec3(1.,1.9,1.))));float li=max(dot(p,S),0.),ed=1.-max(dot(p,-d),0.);m=m*(.035+1.25*li)+vec3(.35,.5,1.)*pow(ed,3.)*(.25+li);
   vec3 sun=mix(vec3(2.0,.62,.10),vec3(2.6,1.7,.7),f3(p*4.+vec3(0.,-uDT*.7,uDT*.3)));m=mix(m,sun,hi);m=mix(m,vec3(0.),smoothstep(.3,.8,lo));c=mix(c,m,smoothstep(0.,.018,b.y));}
  if(ri.a>0.&&tr<tp&&tr<far*1.2)c=mix(c,ri.rgb,ri.a);else if(ri.a>0.&&b.y<0.)c=mix(c,ri.rgb,ri.a);
  vec3 mo=vec3(cos(T*3.2)*.56,.12*sin(T*3.2),sin(T*3.2)*.56);vec2 mb=ball(o-mo,d,.055);if(mb.y>0.&&mb.x<tp){vec3 p=(o+d*mb.x-mo)/.055;c=mix(c,vec3(.72,.74,.8)*(.05+1.1*max(dot(p,S),0.))*(.7+.5*n3(p*3.)),smoothstep(0.,.0006,mb.y));}
  g+=vec3(1.5,.7,.25)*hi*(.06/(im*im*9.+.08))*(.8+.3*n3(vec3(atan(o.y,o.x)*5.,uDT*1.5,1.)));g+=vec3(1.4,.6,.2)*lo*exp(-abs(im-.27)*40.)*1.4;
  float sh=fract(uDT*.11);vec3 s0=vec3(-.7+sh*6.,.5-sh*2.2,-.3);g+=vec3(.9,1.,1.4)*spark(o,d,s0,.012)*step(sh,.25);return vec4(c,1.);}`,
};
// The far wall of the glass, cut in twenty flat sides, catches the light.
const SHELL = `
void wall(vec3 o,vec3 d,out float far,out vec3 n,out float edge){float a=9.,b=9.;n=vec3(0.,1.,0.);const float s=.57735,p=.93417,q=.35682;vec3 N[10];N[0]=vec3(s,s,s);N[1]=vec3(-s,s,s);N[2]=vec3(s,-s,s);N[3]=vec3(s,s,-s);N[4]=vec3(0.,p,q);N[5]=vec3(0.,p,-q);N[6]=vec3(p,q,0.);N[7]=vec3(p,-q,0.);N[8]=vec3(q,0.,p);N[9]=vec3(-q,0.,p);
for(int i=0;i<10;i++){float k=dot(d,N[i]),g=k<0.?-1.:1.,t=(.7947-g*dot(o,N[i]))/max(abs(k),1e-4);if(t<a){b=a;a=t;n=N[i]*g;}else if(t<b)b=t;}far=max(a,0.);edge=b-a;}
float rib(vec3 o){const float s=.57735,p=.93417,q=.35682;vec3 a=abs(o);float x=s*(a.x+a.y+a.z),y=p*a.y+q*a.z,z=p*a.x+q*a.y,w=q*a.x+p*a.z,m=max(max(x,y),max(z,w)),e=9.;if(x<m)e=min(e,m-x);if(y<m)e=min(e,m-y);if(z<m)e=min(e,m-z);if(w<m)e=min(e,m-w);e=min(e,m-s*(a.x+a.y+a.z-2.*min(a.x,min(a.y,a.z))));e=min(e,m-max(max(p*a.y-q*a.z,p*a.x-q*a.y),p*a.z-q*a.x));return e;}
vec3 within(float num){vec3 v=normalize(vO-vE),nn=normalize(vN0),d=refract(v,nn,.76),n;float far,ed;wall(vO,d,far,n,ed);mat3 F=mat3(vX,vY,vZ);vec3 o=vO*F,r=d*F,wn=n*F,g;vec4 c=room(o,r,far,g);
vec3 R=reflect(r,-wn);float li=pow(max(dot(R,LI),0.),5.)*.9+pow(max(dot(R,normalize(vec3(.7,.3,.55))),0.),12.)*.8+.10+.14*max(-wn.y,0.);vec3 w=mix(uB0,uB1,li)+uB1*smoothstep(.05,.0,ed)*.5;c.rgb=mix(w,c.rgb,c.a)+g;float fr=1.-max(dot(nn,-v),0.);c.rgb*=mix(uQ,1.,num)*(1.-.55*fr*fr);return max(c.rgb,0.)+uB1*fr*fr*fr*.5;}`;

const Z = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
// One die's glass. The paint is shared by all dice of the kind; the mood, and how hard it's being shaken, is its own.
export function inhabit(painted, id, q) {
  const u0 = painted.userData; painted.userData = {}; const m = painted.clone(); painted.userData = u0; const A = ROOMS[id], U = { uDT: { value: 40 }, uSp: { value: 3 }, uQ: { value: A.q }, uTi: { value: new THREE.Vector3() }, uMd: { value: new THREE.Vector4() }, uB0: { value: new THREE.Color(A.back[0]) }, uB1: { value: new THREE.Color(A.back[1]) }, uRi: { value: new THREE.Color(A.rim) } }, was = painted.onBeforeCompile, steps = { high: 46, medium: 36 }[q] || 26; m.userData.U = U; if (m.isMeshPhysicalMaterial) m.specularIntensity = .35;
  m.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vO,vE,vN0,vX,vY,vZ,vU;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
{vO=position;vN0=normal;mat3 M=mat3(modelMatrix);float k=1./max(dot(M[0],M[0]),1e-6);mat3 I=transpose(M);vE=I*(cameraPosition-modelMatrix[3].xyz)*k;vZ=normalize(vE);vec3 up=I*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vY=normalize(up-vZ*dot(up,vZ));vX=cross(vY,vZ);vec3 w=normalize(I*vec3(0.,1.,0.));vU=vec3(dot(w,vX),dot(w,vY),dot(w,vZ));}`);
    s.fragmentShader = `#define STEPS ${steps}\n${COMMON}float uPx,uEd;\nuniform vec3 uRi;\n${SCENE[id].replace('MARCHER', MARCH)}\n${SHELL}\n` + s.fragmentShader.replace('#include <map_fragment>', `vec3 paint=texture2D(map,vMapUv).rgb;vec3 how=texture2D(roughnessMap,vRoughnessMapUv).rgb;float solid=max(1.-smoothstep(.14,.26,how.r),smoothstep(.35,.6,how.b));uPx=clamp(length(fwidth(vO))*1.1,.003,.03);float rb=rib(vO);uEd=smoothstep(.030,.030-uPx*.8,rb);float cut=smoothstep(.030,.044,rb);solid=max(solid,uEd);
vec3 room0=solid>.995?vec3(0.):within(smoothstep(.10,.38,length(fract(vRoughnessMapUv*vec2(5.,4.))-vec2(.5,.36))))*paint;diffuseColor.rgb=mix(paint*solid,uRi*(.72+.4*n3(vO*26.)),uEd);room0*=.35+.65*cut;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.26+.16*n3(vO*31.),uEd);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,1.,uEd);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance=mix(room0,totalEmissiveRadiance*(1.-uEd),solid);');
  }; m.customProgramCacheKey = () => `deep-${id}-${steps}`; return m;
}
// Called whenever the die is drawn: what's inside swings after the glass, like water in a bowl.
export function stir(o) {
  const U = o.material.userData.U, d = o.userData, s = d.in ||= { at: 0, t: 40 + (d.seed = Math.random() * 20), sp: 3, x: new THREE.Vector3(), v: new THREE.Vector3(), q: o.getWorldQuaternion(new THREE.Quaternion()), hi: 0, lo: 0, hit: 0 }, now = performance.now() / 1000, dt = Math.min(.05, s.at ? now - s.at : 0); s.at = now; if (still()) { U.uMd.value.set(d.mood > 0 ? 1 : 0, d.mood < 0 ? 1 : 0, 0, 0); return; } if (!dt) return fill(U, s);
  Q1.copy(o.getWorldQuaternion(Q0)).multiply(s.q.invert()); s.q.copy(Q0); if (Q1.w < 0) Q1.set(-Q1.x, -Q1.y, -Q1.z, -Q1.w); Z.set(Q1.x, Q1.y, Q1.z).multiplyScalar(2 / dt).clampLength(0, 16); if (d.hit) { s.hit = Math.min(1, s.hit + d.hit); s.v.addScaledVector(Z, d.hit * .6); d.hit = 0; }
  s.v.addScaledVector(Z, dt * 2.2).addScaledVector(s.x, -46 * dt).multiplyScalar(Math.exp(-3.2 * dt)); s.x.addScaledVector(s.v, dt).clampLength(0, .9); const e = k => 1 - Math.exp(-k * dt); s.hi += ((d.mood > 0 ? 1 : 0) - s.hi) * e(5); s.lo += ((d.mood < 0 ? 1 : 0) - s.lo) * e(4); s.hit *= Math.exp(-5 * dt); s.t += dt; s.sp += dt * (.9 + 9 * s.hi - .9 * s.lo + Math.min(3, Z.length() * .3)); fill(U, s);
}
function fill(U, s) { U.uDT.value = s.t; U.uSp.value = s.sp; U.uTi.value.copy(s.x); U.uMd.value.set(s.hi, s.lo, s.hit, 0); }
