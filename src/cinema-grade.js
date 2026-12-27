const profile=(name,shade,light,beam,scatter,contour,exposure)=>Object.freeze({
  name,shade:Object.freeze(shade),light:Object.freeze(light),beam:Object.freeze(beam),scatter,contour,exposure
})
export const cinemaGrades=Object.freeze([
  profile('砂金',[1.055,1.015,.94],[1.07,1.03,.95],[1.,.72,.38],.165,.07,1.015),
  profile('潮青',[.88,1.035,1.10],[.94,1.06,1.035],[.55,1.,.90],.096,.06,1.),
  profile('炉红',[1.12,.935,.90],[1.10,.985,.93],[1.,.48,.26],.19,.075,.985),
  profile('星夜',[.89,.93,1.12],[.945,.98,1.10],[.62,.65,1.],.085,.065,.96)
])
export const cinemaGrade=zone=>cinemaGrades[Number.isInteger(zone)&&zone>=0&&zone<4?zone:0]
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const luma=c=>c[0]*.24+c[1]*.68+c[2]*.08
const saturation=[.18,.48],highlight=[.65,.98],tone=[.02,.46]
const jump=[.035,.14],bend=[.02,.10],distance=[18,65]

export function gradeWeight(c){
  const high=Math.max(...c),low=Math.min(...c)
  return (1-smooth(...saturation,(high-low)/Math.max(high,.001)))*(1-smooth(...highlight,high))
}
export function gradeColor(c,zone,weight=gradeWeight(c)){
  const g=cinemaGrade(zone),t=smooth(...tone,luma(c))
  return c.map((v,i)=>v*(1+clamp(weight)*(g.shade[i]+(g.light[i]-g.shade[i])*t-1)))
}
export function contourAmount(z,depths,zone,weight=1,quality=1){
  const scale=Math.max(z,1),delta=Math.max(...depths)-z
  const curvature=Math.max(Math.abs(depths[0]+depths[1]-2*z),Math.abs(depths[2]+depths[3]-2*z))
  return smooth(...jump,delta/scale)*smooth(...bend,curvature/scale)*(1-smooth(...distance,z))
    *cinemaGrade(zone).contour*clamp(weight)*clamp(quality)
}

const pair=v=>v.map(x=>x.toFixed(3)).join(',')
export const gradeShader=`
uniform vec3 gradeShade,gradeLight,beamTint;
uniform float contour;
float gradeWeight(vec3 c){
  float high=max(c.r,max(c.g,c.b)),low=min(c.r,min(c.g,c.b));
  return (1.-smoothstep(${pair(saturation)},(high-low)/max(high,.001)))
    *(1.-smoothstep(${pair(highlight)},high));
}
vec3 gradeColor(vec3 c,float weight){
  vec3 tint=mix(gradeShade,gradeLight,smoothstep(${pair(tone)},lum(c)));
  return c*mix(vec3(1.),tint,weight);
}
float depthContour(float z,vec4 depths){
  float scale=max(z,1.);
  float delta=max(max(depths.x,depths.y),max(depths.z,depths.w))-z;
  float curvature=max(abs(depths.x+depths.y-2.*z),abs(depths.z+depths.w-2.*z));
  return smoothstep(${pair(jump)},delta/scale)*smoothstep(${pair(bend)},curvature/scale)
    *(1.-smoothstep(${pair(distance)},z));
}`
