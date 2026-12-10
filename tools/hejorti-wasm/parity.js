// Kör samma WAV genom hejorti.wasm som mww_test kör nativt och skriver samma rader.
const fs=require('fs');
const [,, wasmP, modelP, wavP] = process.argv;
let mem;
const wasi={fd_close:()=>0,fd_seek:()=>0,fd_write:(fd,iov,cnt,np)=>{const v=new DataView(mem.buffer);let n=0;for(let i=0;i<cnt;i++)n+=v.getUint32(iov+i*8+4,true);v.setUint32(np,n,true);return 0;}};
const inst=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(wasmP)),{wasi_snapshot_preview1:wasi});
const x=inst.exports; mem=x.memory; x._initialize();
const model=fs.readFileSync(modelP); const mp=x.mww_alloc(model.length); new Uint8Array(mem.buffer,mp,model.length).set(model);
const e=x.mww_create(mp,model.length,0.94,5,10); if(!e) throw 'init';
const wav=fs.readFileSync(wavP); let off=12; while(wav.toString('ascii',off,off+4)!=='data') off+=8+wav.readUInt32LE(off+4);
const pcm=new Int16Array(wav.buffer.slice(wav.byteOffset+off+8, wav.byteOffset+off+8+wav.readUInt32LE(off+4)));
const buf=x.mww_alloc(320); let maxp=0,hits=0;
for(let i=0;i+160<=pcm.length;i+=160){ new Int16Array(mem.buffer,buf,160).set(pcm.subarray(i,i+160));
  const d=x.mww_process(e,buf,160); const p=x.mww_last_prob(e); if(p>maxp)maxp=p;
  if(d){console.log('DETECT '+(i/16000).toFixed(2)+' s');hits++;} if(process.env.PROBS)console.log(i+' '+p); }
console.log('maxprob '+maxp+' ('+(maxp/255).toFixed(3)+') hits '+hits);
