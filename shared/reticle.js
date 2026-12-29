import {wall} from './rules.js'

// Match a shot's yaw offsets, including the instant the server sees ADS.
export const volleyStep=(arrows,ads)=>arrows?.097:ads?.041:.13

// Both placement preview and authority reserve 20 cm on exit. A distance
// below one metre means the device cannot be deployed at this angle.
export function deployDistance(map,o,d,shield){
  const max=shield?3.25:9
  const edge=(v,u,bound)=>u&&Number.isFinite(bound)?(Math.sign(u)*(bound-.2)-v)/u:Infinity
  return Math.min(max,edge(o.x,d.x,map.w),edge(o.z,d.z,map.d),wall(o,d,map,.18,max+.2)-.2)
}
