"""검증 전용: 지면 정점들을 상한이 있는 번갈아 쓰는 GPU 버퍼에 업로드한다."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-array-qa.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
e(' private buffer?:WebGLBuffer;', ''' private buffer?:WebGLBuffer;
 private readonly qaRingOn=new URLSearchParams(location.search).get('qaVertexRing')==='1';
 private readonly qaRing: ({buffer:WebGLBuffer;bytes:number}|undefined)[]=[undefined,undefined,undefined];
 private qaRingNext=0;
 private uploadVertices(at:number){
  const gl=this.gl,bytes=at*4,stats=(globalThis as any).__qaVertexRingStats;
  if(stats){stats.calls++;stats.bytes+=bytes;}
  if(this.qaRingOn){
   const i=this.qaRingNext;this.qaRingNext=(i+1)%this.qaRing.length;
   let slot=this.qaRing[i];
   if(!slot){
    const buffer=gl.createBuffer();
    if(buffer){slot={buffer,bytes:0};this.qaRing[i]=slot;}
   }
   if(slot){
    gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
    if(slot.bytes<bytes){
     slot.bytes=Math.ceil(bytes/65536)*65536;
     gl.bufferData(gl.ARRAY_BUFFER,slot.bytes,gl.DYNAMIC_DRAW);
     if(stats){stats.allocations++;stats.peakBytes=Math.max(stats.peakBytes,this.qaRing.reduce((n,x)=>n+(x?.bytes??0),0));}
    }
    gl.bufferSubData(gl.ARRAY_BUFFER,0,this.cpu,0,at);
    if(stats)stats.reuses++;
    return;
   }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!);
  gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,at),gl.STREAM_DRAW);
  if(stats)stats.allocations++;
 }''')
e('  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!);\n  gl.enableVertexAttribArray(0);','  this.uploadVertices(at);\n  gl.enableVertexAttribArray(0);')
e('  gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,at),gl.STREAM_DRAW);\n  gl.drawArrays','  gl.drawArrays')
e('  if(this.buffer)this.gl.deleteBuffer(this.buffer);','''  if(this.buffer)this.gl.deleteBuffer(this.buffer);
  for(let i=0;i<this.qaRing.length;i++){
   const slot=this.qaRing[i];if(slot)this.gl.deleteBuffer(slot.buffer);
   this.qaRing[i]=undefined;
  }
  this.qaRingNext=0;''')
p.write_text(s)
