// Test-only capture of the WebGL frame and the targeting overlay. Copy before
// WebGL invalidates the drawing buffer. Record the SFX bus only, without music.
export function captureCombat(game,width,height){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{alpha:false}),stream=canvas.captureStream(60)
  const chunks=[]
  let recorder,audio
  function frame(){
    if(!recorder){
      const bus=game.audio.master
      if(bus){
        audio=bus.context.createMediaStreamDestination()
        bus.connect(audio)
        stream.addTrack(audio.stream.getAudioTracks()[0])
      }
      recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:7200000})
      recorder.ondataavailable=e=>chunks.push(e.data)
      recorder.start(1000)
    }
    ctx.drawImage(document.getElementById('scene'),0,0,width,height)
    ctx.drawImage(document.getElementById('overlay'),0,0,width,height)
  }
  window.saveCombat=async()=>{
    await new Promise(done=>{recorder.onstop=done;recorder.stop()})
    if(audio)game.audio.master.disconnect(audio)
    for(const track of stream.getTracks())track.stop()
    for(const chunk of chunks){
      const data=await new Promise(done=>{
        const reader=new FileReader()
        reader.onload=()=>done(reader.result.split(',').at(-1))
        reader.readAsDataURL(chunk)
      })
      await window.saveChunk(data)
    }
  }
  return frame
}
