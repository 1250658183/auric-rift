// Each connection has its own outbound history. Only the public state of
// the room enters that history. The one-seat resume ticket is sent verbatim.
export const compression={clientNoContextTakeover:true,zlibDeflateOptions:{level:6},threshold:640}

export function send(ws,message){
  if(ws?.readyState===1)ws.send(JSON.stringify(message),{compress:false})
}
export function broadcast(seats,frame){
  for(const {ws} of seats){
    if(ws?.readyState!==1||ws.bufferedAmount>=128000)continue
    ws.send(frame,{compress:true})
  }
}
