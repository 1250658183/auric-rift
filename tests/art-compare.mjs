// Director's contact sheet in motion. Reads only the matching full-resolution
// JPEG frames from art-study, leaving the blind test and the game untouched.
import {chromium} from 'playwright-core'
import {copyFile,mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'

const root='proof/art-study',dir=root+'/quad'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,
  args:['--disable-background-networking','--disable-sync']})
try{
  const page=await browser.newPage()
  await page.route('**/*',r=>{
    const path=new URL(r.request().url()).pathname
    if(path==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas width="1920" height="1080"></canvas>'})
    if(/^\/[ABCD]\/\d{4}\.jpg$/.test(path))return r.fulfill({path:root+path})
    return r.abort()
  })
  await page.goto('http://localhost/')
  await page.exposeFunction('frame',(name,jpeg)=>writeFile(dir+'/'+name,Buffer.from(jpeg.split(',')[1],'base64')))
  await page.evaluate(async()=>{
    const el=document.querySelector('canvas'),c=el.getContext('2d',{alpha:false})
    c.imageSmoothingQuality='high'
    const gold='#ffd78f',jade='#79e3cc',paper='#f0ebe0',navy='#081421'
    function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function title(t,x,y,s,color=paper){
      c.fillStyle=color;c.font='600 '+s+'px "PingFang SC",sans-serif';c.fillText(t,x,y)
    }
    const labels=['原版','近景精修','动作与音效','精修与反馈']
    const names=['未命中','普通寄针','弱点未破招','破招','归巢']
    for(let i=0;i<240;i++){
      const file=String(i).padStart(4,'0')+'.jpg'
      const images=await Promise.all(Array.from('ABCD',async key=>{
        const im=new Image();im.src='/'+key+'/'+file;await im.decode();return im
      }))
      box(0,0,1920,1080,navy)
      title('鎏 沙 裂 境',56,47,30,gold);title('蜂巢   /   赤帆旗将',283,46,24)
      names.forEach((name,j)=>{
        const x=636+j*198,on=Math.floor(i/48)===j
        title('0'+(j+1),x,45,16,on?gold:'#738a9b')
        title(name,x+32,46,24,on?paper:'#8a9da8')
        if(on)box(x,59,176*(i%48+1)/48,3,gold)
      })
      title('音轨   D',1742,46,23,jade)
      for(const [j,im] of images.entries()){
        const x=70+j%2*892,y=76+Math.floor(j/2)*500
        c.drawImage(im,x,y,880,495)
        box(x,y,236,46,'rgba(8,20,33,.88)')
        box(x,y,5,46,j<2?gold:jade)
        title('ABCD'[j],x+21,y+32,26,j<2?gold:jade)
        title(labels[j],x+65,y+32,23)
      }
      await window.frame(file,el.toDataURL('image/jpeg',.94))
    }
  })
}finally{await browser.close()}
await copyFile(root+'/D/audio.wav',dir+'/audio.wav')
execFileSync('swift',['tests/art-encode.swift',dir,root+'/comparison.mp4','30'],{stdio:'inherit'})
