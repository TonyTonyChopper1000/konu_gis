import * as THREE from 'three';

export const NOISE = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.; a*=.5; } return s; }`;

/** Sky as a lat-long image: single scattering through Earth's atmosphere, plus a night sky with stars. */
export const skyFragment = /* glsl */ `
precision highp float; varying vec2 vUv; uniform vec3 uSun; uniform float uClouds;
${NOISE}
const float PI=3.14159265, RE=6371e3, RA=6471e3; const vec3 BR=vec3(5.5e-6,13.0e-6,22.4e-6), BO=vec3(2.05e-6,4.98e-6,.21e-6); const float BM=18e-6, HR=8e3, HM=1.2e3, G=.76;
vec2 hit(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 scatter(vec3 d, vec3 s){
  vec3 o=vec3(0.,RE+550.,0.); vec2 p=hit(o,d,RA); vec2 g=hit(o,d,RE); float end=p.y; if(g.x>0.) end=min(end,g.x);
  const int N=20, M=6; float st=end/float(N), t=0.; vec3 R=vec3(0),Mi=vec3(0); float oR=0.,oM=0.; float mu=dot(d,s);
  float pR=3./(16.*PI)*(1.+mu*mu), pM=3./(8.*PI)*((1.-G*G)*(1.+mu*mu))/((2.+G*G)*pow(1.+G*G-2.*mu*G,1.5));
  for(int i=0;i<N;i++){ vec3 x=o+d*(t+st*.5); float h=length(x)-RE; float dR=exp(-h/HR)*st, dM=exp(-h/HM)*st; oR+=dR; oM+=dM;
    float ls=hit(x,s,RA).y/float(M), lt=0., lR=0.,lM=0.; for(int j=0;j<M;j++){ float lh=length(x+s*(lt+ls*.5))-RE; lR+=exp(-max(lh,0.)/HR)*ls; lM+=exp(-max(lh,0.)/HM)*ls; lt+=ls; }
    float bb=dot(x,s); float shade=bb>0.?1.:smoothstep(-3e3,14e3,sqrt(max(dot(x,x)-bb*bb,0.))-RE); vec3 a=exp(-((BR+BO)*(oR+lR)+BM*1.1*(oM+lM)))*shade; R+=dR*a; Mi+=dM*a; t+=st; }
  return 20.*(pR*BR*R+pM*BM*Mi);
}
void main(){
  float ph=(vUv.x-.5)*2.*PI, th=(vUv.y-.5)*PI; vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph)); float up=max(d.y,0.);
  vec3 v=normalize(vec3(d.x,max(d.y,.004),d.z)); vec3 c=scatter(v,uSun);
  float day=smoothstep(-.10,.10,uSun.y);
  if(d.y>.02){ vec2 q=d.xz/(d.y+.12)*1.5; float n=fbm2(q*1.7+fbm2(q*3.)*.7); float cl=smoothstep(.52,.86,n)*uClouds*smoothstep(.02,.25,d.y);
    float lum=dot(c,vec3(.3,.5,.2)); vec3 lit=mix(vec3(lum)*1.25,vec3(1.,.93,.86)*(.35+1.1*smoothstep(-.02,.5,uSun.y)),.55)*day; lit+=c*.5; c=mix(c,lit,cl*.75); }
  vec3 night=mix(vec3(.020,.021,.030),vec3(.0035,.0055,.014),pow(up,.45)); night+=vec3(.030,.017,.009)*pow(1.-up,10.);
  vec2 sp=vec2(ph,th)*170.; float st=step(.9982,hash21(floor(sp)))*smoothstep(.5,.0,length(fract(sp)-.5))*(.4+hash21(floor(sp)+3.)); night+=st*vec3(.8,.85,1.)*.55*smoothstep(.06,.4,d.y);
  c+=night*(1.-smoothstep(-.18,-.02,uSun.y));
  float tw=smoothstep(-.22,-.01,uSun.y)*(1.-smoothstep(.04,.30,uSun.y)); vec2 az=normalize(d.xz+1e-5); float toward=.5+.5*dot(az,normalize(uSun.xz+1e-5)); c+=tw*mix(mix(vec3(.15,.11,.11),vec3(.66,.31,.12),toward*toward),vec3(.055,.085,.17),pow(up,.42));
  if(d.y<0.) c=mix(c,vec3(.30,.31,.27)*dot(c,vec3(.33))*1.7,smoothstep(-.06,-.5,d.y)*.8);
  gl_FragColor=vec4(max(c,0.),1.);
}`;

export const waterVertex = /* glsl */ `
uniform float uTime,uAmp; varying vec3 vW; varying vec3 vN; varying vec2 vUv; attribute float aEdge; varying float vEdge;
#include <common>
#include <shadowmap_pars_vertex>
vec3 gerstner(vec2 p, vec2 dir, float len, float steep, inout vec3 tn, inout vec3 bn){ float k=6.28318/len, c=sqrt(9.8/k), f=k*(dot(dir,p)-c*uTime), a=steep/k*uAmp;
  float s=steep*uAmp; tn+=vec3(-dir.x*dir.x*s*sin(f),dir.x*s*cos(f),-dir.x*dir.y*s*sin(f)); bn+=vec3(-dir.x*dir.y*s*sin(f),dir.y*s*cos(f),-dir.y*dir.y*s*sin(f)); return vec3(dir.x*a*cos(f),a*sin(f),dir.y*a*cos(f)); }
void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 tn=vec3(1,0,0),bn=vec3(0,0,1); vec2 p=w.xz; vec3 o=vec3(0);
  o+=gerstner(p,normalize(vec2(1.,.35)),3.1,.12,tn,bn); o+=gerstner(p,normalize(vec2(-.4,1.)),1.9,.10,tn,bn); o+=gerstner(p,normalize(vec2(.7,-.7)),1.1,.07,tn,bn);
  o*=smoothstep(0.,.12,aEdge); w.xyz+=o; vW=w.xyz; vN=normalize(cross(bn,tn)); vUv=uv; vEdge=aEdge; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** Two scrolling ripple layers, Fresnel sky reflection, colour by depth, shore foam and, for pools, caustics. */
export const waterFragment = /* glsl */ `
uniform float uTime,uPool,uDay,uNightGlow; uniform vec3 uSun,uSunColor,uDeep,uShallow,uFog; uniform float uFogDensity; uniform sampler2D uSky; varying vec3 vW,vN; varying vec2 vUv; varying float vEdge;
#include <common>
${NOISE}
vec3 sky(vec3 d){ return texture2D(uSky,vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5)).rgb; }
vec2 rip(vec2 p){ float e=.07; float a=fbm2(p),b=fbm2(p+vec2(e,0)),c=fbm2(p+vec2(0,e)); return vec2(a-b,a-c)/e; }
float caustic(vec2 p){ float s=0.; for(int k=0;k<2;k++){ vec2 q=p*(1.5+float(k)*.9)+float(k)*7.; vec2 i=floor(q),f=fract(q); float m=1.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float h=hash21(i+g); vec2 o=.5+.42*sin(uTime*.9+6.28*vec2(h,fract(h*17.3))); m=min(m,length(g+o-f)); } s+=pow(m,3.2); } return s; }
void main(){ vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
  vec2 r=rip(vW.xz*1.6+uTime*vec2(.12,.07))+rip(vW.xz*3.7-uTime*vec2(.09,.15))*.6; float cal=1./(1.+dist*.012);
  vec3 n=normalize(vN+vec3(r.x,0.,r.y)*(.16+.1*(1.-uPool))*cal);
  float F=.02+.98*pow(1.-max(dot(n,V),0.),5.); vec3 R=reflect(-V,n); R.y=abs(R.y); vec3 refl=min(sky(R),vec3(6.));
  float depth=smoothstep(0.,mix(.9,.3,uPool),vEdge); float lum=uDay; vec3 body=mix(uShallow,uDeep,depth);
  vec2 fl=vW.xz-V.xz/max(V.y,.25)*.6+n.xz*.8;
  if(uPool>.5){ vec2 t=abs(fract(fl*2.2)-.5); body*=1.-.13*smoothstep(.46,.49,max(t.x,t.y)); body+=caustic(fl)*.55*uSunColor*vec3(.5,.75,.72)*max(uSun.y,0.); }
  vec3 c=body*(lum*(.35+.75*max(uSun.y,0.)))*(uSunColor*.35+.65)+body*uNightGlow*uPool*1.3;
  c=mix(c,refl,F); vec3 H=normalize(uSun+V); c+=uSunColor*pow(max(dot(n,H),0.),420.)*18.*step(0.,uSun.y);
  float foam=(1.-smoothstep(0.,.05,vEdge))*smoothstep(.42,.7,fbm2(vW.xz*3.+uTime*.25))*(1.-uPool); c=mix(c,vec3(.8)*lum,foam*.6);
  c=mix(c,uFog,1.-exp(-uFogDensity*uFogDensity*dist*dist)); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Adds a gentle sway to foliage. Movement grows with height above the root. */
export function addWind(m: THREE.Material, time: { value: number }, amount: number, flex: number) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.uWind = time;
    s.vertexShader = `uniform float uWind;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 wp=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      #else
        vec3 wp=vec3(0.);
      #endif
      float k=pow(max(position.y,0.)*${flex.toFixed(3)},1.5)*${amount.toFixed(3)}; float g=.6+.4*sin(uWind*.35+wp.x*.03);
      transformed.x+=sin(uWind*1.4+wp.x*.31+wp.z*.23+position.y*.5)*k*g; transformed.z+=cos(uWind*1.1+wp.z*.29+position.x*.7)*k*.6*g;`);
  };
  const key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => `${key.call(m)}wind${amount}-${flex}`;
}
