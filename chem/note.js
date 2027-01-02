/* 필기를 삼성 노트(.sdocx), 굿노트(.goodnotes), PDF 파일로 만듦. 세 사이트가 같은 파일을 씀.
   앞의 두 형식은 공식 문서가 없어서 아래 두 공개 코드가 밝혀 둔 구조를 따름.
   SDOCX-Importer-Obsidian (https://github.com/ThiagoMonaco/SDOCX-Importer-Obsidian) Copyright (c) 2026 Thiago Monaco
   InkBridge (https://github.com/Aurora-cloud929/inkbridge) Copyright (c) 2026 InkBridge Contributors
   MIT License. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"),
   to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
   The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
   PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
   쪽 = {w, h, jpg:바탕 그림 바이트, jw, jh, ink:필기까지 그린 그림(PDF용), s:[{p:[[x,y,반지름,필압0~1]], w:굵기, c:'#rrggbb', hl:형광펜}]} */
window.Note=(()=>{
const TE=new TextEncoder(),cat=(...l)=>{const o=new Uint8Array(l.reduce((a,b)=>a+b.length,0));let i=0;for(const b of l){o.set(b,i);i+=b.length}return o};
class Bin{constructor(){this.d=new Uint8Array(256);this.length=0}
 room(n){if(this.length+n>this.d.length){const x=new Uint8Array(Math.max(this.length+n,this.d.length*2));x.set(this.d);this.d=x}return new DataView(this.d.buffer)}
 bytes(b){this.room(b.length);this.d.set(b,this.length);this.length+=b.length;return this}
 zeros(n){this.room(n);this.length+=n;return this}
 u8(v){this.room(1).setUint8(this.length,v);this.length++;return this}
 u16(v){this.room(2).setUint16(this.length,v,true);this.length+=2;return this}
 u32(v){this.room(4).setUint32(this.length,v,true);this.length+=4;return this}
 u64(v){this.room(8).setBigUint64(this.length,BigInt(v),true);this.length+=8;return this}
 f32(v){this.room(4).setFloat32(this.length,v,true);this.length+=4;return this}
 f64(v){this.room(8).setFloat64(this.length,v,true);this.length+=8;return this}
 ascii(s){return this.bytes(TE.encode(s))}
 utf16(s){for(let i=0;i<s.length;i++)this.u16(s.charCodeAt(i));return this}
 str(s){return this.u16(s.length).utf16(s)}
 sized(b){return this.u32(b.length).bytes(b)}
 rect(r){for(const n of r)this.f64(n);return this}
 patch(p,v){new DataView(this.d.buffer).setUint32(p,v,true);return this}
 set(p,v){this.d[p]=v;return this}
 end(){return this.d.slice(0,this.length)}}
const sha=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)),hex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');

/* ZIP */
let CT;const crc=b=>{CT||=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n});let c=-1;for(const v of b)c=CT[(c^v)&255]^c>>>8;return(c^-1)>>>0};
async function squeeze(b){if(!window.CompressionStream||b.length<64)return null;try{return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())}catch{return null}}
async function zip(files){const o=new Bin(),c=new Bin(),t=new Date(),tm=t.getHours()<<11|t.getMinutes()<<5|t.getSeconds()>>1,dt=t.getFullYear()-1980<<9|t.getMonth()+1<<5|t.getDate();
 for(const [name,data,raw] of files){const n=TE.encode(name),z=raw?null:await squeeze(data),m=z&&z.length<data.length?8:0,b=m?z:data,at=o.length,x=crc(data);
  o.u32(0x04034b50).u16(20).u16(0).u16(m).u16(tm).u16(dt).u32(x).u32(b.length).u32(data.length).u16(n.length).u16(0).bytes(n).bytes(b);
  c.u32(0x02014b50).u16(20).u16(20).u16(0).u16(m).u16(tm).u16(dt).u32(x).u32(b.length).u32(data.length).u16(n.length).u16(0).u16(0).u16(0).u16(0).u32(0).u32(at).bytes(n)}
 const at=o.length;return o.bytes(c.end()).u32(0x06054b50).u16(0).u16(0).u16(files.length).u16(files.length).u32(c.length).u32(at).u16(0).end()}

/* ── 삼성 노트 ── */
const VER=4000,rgb=c=>parseInt(c.slice(1),16),ident=(id,now)=>sha(TE.encode(id+now));
function uid(){const r=crypto.getRandomValues(new Uint8Array(16)),v=new DataView(r.buffer),t=BigInt(Date.now())*10000n+0x01b21dd213814000n;
 v.setUint32(0,Number(t&0xffffffffn));v.setUint16(4,Number(t>>32n&0xffffn));v.setUint16(6,Number(t>>48n&0xfffn)|0x1000);r[8]=r[8]&63|128;r[10]|=1;
 return hex(r).replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-')}
const rec=(t,d)=>new Bin().u32(d.length+6).u16(t).bytes(d).end();
function base(id,r,w,h,now,kind){const b=new Bin().u32(0).u16(0).u32(105).u8(2).u16(0x1bf).u8(4).u32({image:0xe000,note:0x4000}[kind]||0x6000).u32(VER).u16(36).ascii(id).u64(now).rect(r).u32(0).u8(0);
 if(kind==='note')b.u32(w).u32(0);else{b.u64(now).u32(w).u32(h);if(kind==='image')b.u8(2)}return b.patch(0,b.length).end()}
async function obj(t,body,id,now){const h=await ident(id,now);return{h,d:new Bin().u8(t).u16(0).u32(body.length+32).bytes(body).bytes(h).end()}}
const dl=(v,k)=>(v&0x8000?-1:1)*(v&0x7fff)/k;
function sStroke(s,w,h,now){const id=uid(),P=s.p.length>1?s.p:[s.p[0],s.p[0]],n=P.length,g=new Bin().f64(P[0][0]).f64(P[0][1]),at=[P[0][0],P[0][1]];
 for(let i=1;i<n;i++)for(const a of[0,1]){const v=P[i][a]-at[a],x=Math.min(32767,Math.round(Math.abs(v)*32))|(v<0?0x8000:0);g.u16(x);at[a]+=dl(x,32)}
 let q=Math.fround(P[0][3]);g.f32(q);for(let i=1;i<n;i++){const v=P[i][3]-q,x=Math.round(Math.abs(v)*4096)|(v<0?0x8000:0);g.u16(x);q+=dl(x,4096)}
 g.u32(0);for(let i=1;i<n;i++)g.u16(8);for(let a=0;a<2;a++){g.f32(0);for(let i=1;i<n;i++)g.u16(0)}g.u16(3);
 const o=new Bin().u32(20+g.length).u8(2).u16(s.hl?0x465:0x425).u8(4).u32(s.hl?0x248e:0x258e).u16(n).bytes(g.end()).u32(s.hl?3:1).u32(((s.hl?102:255)<<24|rgb(s.c))>>>0).f32(s.w).u32(s.hl?2:0);
 if(!s.hl)o.f32(s.w);o.u32(1).f32(Math.max(.1,s.w-2.5));
 const X=P.map(p=>p[0]),Y=P.map(p=>p[1]),mm=(f,l)=>l.reduce((a,b)=>f(a,b)),r=[mm(Math.min,X)-s.w,mm(Math.min,Y)-s.w,mm(Math.max,X)+s.w,mm(Math.max,Y)+s.w];
 return obj(1,cat(base(id,r,w,h,now),rec(1,o.end())),id,now)}
function shBase(r,min){const b=new Bin().u32(min?27:91).bytes([1,0,1,12]).u32(min?0:4);if(!min){const [l,t,R,B]=r;b.rect([(l+R)/2,t,R,(t+B)/2,(l+R)/2,B,l,(t+B)/2])}
 return rec(6,b.u32(4).zeros(5).u32(19).u16(1).u32(2).u32(255).zeros(9).u32(12).zeros(12).end())}
function shPre(r,own,mask,min){const b=new Bin().u32(own).bytes([1,mask===0x20?0:4,4]).u32(mask).u32(4).rect(r).u32(0);if(min)return b.zeros(5);
 b.u32(73).u32(5);[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]].forEach((p,i)=>b.u8(i?2:1).f64(p[0]).f64(p[1]));return b.u16(6)}
function sImage(bind,w,h,now){const id=uid(),r=[0,0,w,h],s=shPre(r,135,0x20,false).u32(62).u8(2).u8(0).u32(bind).zeros(24).f32(100).f32(100).f32(0).u8(0).zeros(16).u32(w);
 return obj(3,cat(base(id,r,w,h,now,'image'),shBase(r),rec(7,s.end()),rec(3,new Uint8Array([0,0,0,0,1,0,4,0,0,0,0]))),id,now)}
async function sPage(pg,bind,now){const w=Math.ceil(pg.w),h=Math.ceil(pg.h),id=uid(),l=[];
 if(bind!=null)l.push(await sImage(bind,w,h,now));
 for(const s of pg.s)for(let i=0;i<s.p.length;i+=59999){l.push(await sStroke({...s,p:s.p.slice(i,i+60000)},w,h,now));if(s.p.length-i<=60000)break}
 const p=new Bin().zeros(18).u32(0).u32(w).u32(h).zeros(8).str(id).u64(now).u32(VER).u32(VER);p.zeros(128-p.length);let props=0x70;if(l.length){props|=1;p.rect([0,0,w,h])}
 p.u32(2).u32(0xfffcfcfc).u32(w);const at=p.length,L=uid(),x=new Bin().str(L).u64(now);
 p.u16(1).u16(0).u32(16+x.length).u32(at+20).bytes([1,2,1,0x18]).u32(0).bytes(x.end()).u32(l.length);for(const o of l)p.bytes(o.d);
 const lh=await sha(cat(...l.map(o=>o.h),await ident(L,now)));p.bytes(lh).patch(0,at).patch(4,128).set(8,4).set(13,4).patch(14,props);
 const ph=await sha(cat(lh,await ident(id,now)));return{id,h:ph,w,ht:h,d:p.bytes(ph).ascii('Page for SAMSUNG S-Pen SDK').end()}}
const TAIL=new Uint8Array([15,0,0,0,2,0,0,0,0,0,1,0,2,0,0]);
const sTitle=t=>{const b=new Bin().u32(t.length).utf16(t).u32(0).u32(t.length?1:0);if(t.length)b.u16(20).u32(6).u32(0).u32(1).u32(0).u32(0);return b.f32(11.25).f32(0).f32(11.25).f32(0).u8(0).u16(0).u32(0).u32(0).end()};
function sEmpty(n){const b=new Bin().u32(0).u32(2);for(const t of[3,1]){b.u16(24).u32(t).u32(0).u32(0).u32(1);t===3?b.f32(14):b.u32(0xff252525);b.u32(0)}
 b.u32(1).u16(20).u32(3).u32(0).u32(1).u32(0).u32(0).f32(16).f32(10).f32(16).f32(10).u8(0).u16(n);for(let i=0;i<n;i++)b.u32(i?0:0xffffffff).u32(i?0:1);return b.u32(0).u32(0).end()}
function sText(d,w,now,title){const id=uid(),r=[0,0,0,0],s=shPre(r,62,title?1:0x2001,true).sized(d);if(!title)s.u8(2);return cat(base(id,r,w,0,now,'note'),shBase(r,true),rec(7,s.end()),TAIL)}
async function sdocx(title,pages){const now=Date.now()*1000,media=new Bin().u32(5500).u16(pages.length),F=[],PG=[];
 for(let i=0;i<pages.length;i++){const p=pages[i],n=`${i}@image.jpg`;media.sized(new Bin().u32(i).str(n).ascii(hex(await sha(p.jpg))).u16(1).u64(now).u8(1).end());F.push(['media/'+n,p.jpg,true]);PG.push(await sPage(p,i,now))}
 PG.push(await sPage({w:pages[0].w,h:pages[0].h,s:[]},null,now));
 const w=Math.max(...PG.map(p=>p.w)),h=8+PG.reduce((a,p)=>a+p.ht,0),PN='com.samsung.android.sdk.pen.pen.preload.';
 const b=new Bin().u32(0).u8(4).u32(8).u8(4).u32(0xc8e80).u32(VER).str('').u32(5).u64(now).u64(now).u32(w).u32(h).u32(0).u32(8).u32(VER).sized(sText(sTitle([...title].slice(0,120).join('')),w,now,true)).sized(sText(sEmpty(PG.length),w,now)).u32(PG[0].w).u32(PG[0].ht);
 b.patch(0,b.length).u32(0).u32(0xffffffff).u64(0);const ids=new Bin().u16(4);[PN+'FountainPen','18;0;100;',PN+'Marker4','18;0;100;'].forEach((s,i)=>ids.u32(i).str(s));b.sized(ids.end()).u32(0);
 const pen=new Bin().str(PN+'FountainPen').f32(2).u32(0xff252525).u32(1).str('').u32(0).u32(50).u32(1).f32(0).u32(0).f32(0).f32(0).f32(37/255).u32(0).zeros(8).f32(1).zeros(20).u32(5).zeros(20);
 b.u32(pen.length+4).bytes(pen.end()).u32(2).u32(2);const nh=await sha(b.end()),note=b.bytes(nh).end();
 const e=new Bin().u32(VER).str('').u64(now).u32(0).str('').u32(w).f32(h).str('').u32(0xffffffff).u32(0xffffffff).str('').u32(VER).u64(now).u32(0).u16(0).u16(0).str('').u32(0).u32(0).u64(now).u64(Math.floor(now/1000)).u64(0).str('').u32(2).u32(2).u64(0xffffffffffffffffn).u32(0).u32(0).u32(0).ascii('Document for S-Pen SDK');
 const end=new Bin().u16(e.length).bytes(e.end()).end(),ix=new Bin().bytes(nh).u16(PG.length);for(const p of PG)ix.str(p.id).bytes(p.h);
 return cat(await zip([['pageIdInfo.dat',ix.end()],...PG.map(p=>[p.id+'.page',p.d]),['media/mediaInfo.dat',media.ascii('EOFX').end()],...F,['note.note',note],['end_tag.bin',end]]),end)}

/* ── PDF: 쪽마다 그림 한 장 ── */
function pdf(list){const o=new Bin(),at=[],n=list.length,num=v=>+v.toFixed(2)+'',ob=(i,head,data)=>{at[i]=o.length;o.ascii(`${i} 0 obj\n${head}`);if(data)o.ascii('\nstream\n').bytes(data).ascii('\nendstream');o.ascii('\nendobj\n')};
 o.ascii('%PDF-1.4\n%').bytes([0xe2,0xe3,0xcf,0xd3,10]);ob(1,'<</Type/Catalog/Pages 2 0 R>>');ob(2,`<</Type/Pages/Count ${n}/Kids[${list.map((_,i)=>`${3+i*3} 0 R`).join(' ')}]>>`);
 list.forEach((p,i)=>{const k=3+i*3,c=TE.encode(`q ${num(p.w)} 0 0 ${num(p.h)} 0 0 cm /I Do Q`);ob(k,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${num(p.w)} ${num(p.h)}]/Resources<</XObject<</I ${k+2} 0 R>>>>/Contents ${k+1} 0 R>>`);ob(k+1,`<</Length ${c.length}>>`,c);
  ob(k+2,`<</Type/XObject/Subtype/Image/Width ${p.jw}/Height ${p.jh}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.length}>>`,p.jpg)});
 const x=o.length,m=at.length;o.ascii(`xref\n0 ${m}\n0000000000 65535 f \n`);for(let i=1;i<m;i++)o.ascii(String(at[i]).padStart(10,'0')+' 00000 n \n');
 return o.ascii(`trailer\n<</Size ${m}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`).end()}
const pt=p=>{const k=842/Math.max(p.w,p.h);return{w:p.w*k,h:p.h*k}};

/* ── 굿노트 ── */
const vi=v=>{v=BigInt(v);const o=[];do{let b=Number(v&127n);v>>=7n;o.push(v?b|128:b)}while(v);return new Uint8Array(o)},tag=(f,w)=>vi(f<<3|w);
const I=(f,v)=>cat(tag(f,0),vi(v)),B=(f,b)=>cat(tag(f,2),vi(b.length),b),T=(f,s)=>B(f,TE.encode(s)),F=(f,v)=>cat(tag(f,5),new Bin().f32(v).end()),DD=(f,v)=>cat(tag(f,1),new Bin().f64(v).end()),R=b=>cat(vi(b.length),b),E=new Uint8Array(0);
const DOC=5761867854739477820n,SV=24;
const gid=min=>{const r=crypto.getRandomValues(new Uint8Array(16));r[6]=r[6]&15|64;r[8]=r[8]&63|128;if(min&&!r[15])r[15]=1;return hex(r).toUpperCase().replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-')};
const dec=u=>u.slice(0,-2)+(parseInt(u.slice(-2),16)-1&255).toString(16).padStart(2,'0').toUpperCase();
const clk=n=>cat(I(1,n),I(2,crypto.getRandomValues(new Uint32Array(1))[0]||1)),ec=()=>clk(1),col=(r,g,b,a)=>cat(F(1,r),F(2,g),F(3,b),F(4,a)),cw2=()=>B(2,ec()),cw12=()=>cat(I(1,1),B(2,ec()));
const zi=n=>B(1,cat(n>1?I(1,n-1):E,I(2,(256655486+n*2654435761)%4294967296||1)));
/* 압축 안 한 bv4 덩어리 */
const bv4=d=>{const o=new Bin();for(let i=0;i<d.length;i+=65536){const c=d.subarray(i,i+65536);o.ascii('bv4-').u32(c.length).bytes(c)}return o.ascii('bv4$').end()};
function tpl(pts){const P=[];for(const p of pts)if(!P.length||Math.hypot(p[0]-P.at(-1)[0],p[1]-P.at(-1)[1])>=.05)P.push(p);if(P.length<2)P.push([P[0][0]+.1,P[0][1]+.1,P[0][2]]);
 const n=P.length-1,H=Math.PI/2,nz=a=>a>Math.PI?a-2*Math.PI:a<-Math.PI?a+2*Math.PI:a,a2=[],a5=[],a7=[],a8=[];
 for(let i=0;i<n;i++){const [x,y,r]=P[i],[X,Y,Q]=P[i+1];a2.push((x+X)/2,(y+Y)/2,(r+Q)/2,X,Y,Q);const t=Math.atan2(Y-y,X-x),l=nz(t-H),m=nz(t+H),c=Math.cos(l),s=Math.sin(l),C=Math.cos(m),S=Math.sin(m);
  const lx=x+r*c,ly=y+r*s,rx=x+r*C,ry=y+r*S,Rx=X+Q*C,Ry=Y+Q*S,Lx=X+Q*c,Ly=Y+Q*s;a5.push(lx,ly);a8.push(x,y,r,l,m,X,Y,Q,m,l);
  a7.push(rx+(Rx-rx)/3,ry+(Ry-ry)/3,rx+2*(Rx-rx)/3,ry+2*(Ry-ry)/3,Rx,Ry,Lx+(lx-Lx)/3,Ly+(ly-Ly)/3,Lx+2*(lx-Lx)/3,Ly+2*(ly-Ly)/3,lx,ly)}
 const b=new Bin().u16(2),U=l=>{b.u32(l.length);for(const v of l)b.u16(v)},V=l=>{b.u32(l.length);for(const v of l)b.f32(v)},rep=l=>Array.from({length:n},()=>l).flat();
 U([0,...rep([1])]);V(P[0].slice(0,3));V(a2);U(rep([5]));U(rep([0,3,2,3,2]));V(a5);b.u32(0);V(a7);V(a8);U(rep([1,1]));
 const f=TE.encode('vA(v)A(u)A(u)A(v)A(v)A(u)A(u)A(u)A(u)A(v)\0');return cat(TE.encode('tpl\0'),new Bin().u32(8+f.length+b.length).end(),f,b.end())}
async function goodnotes(title,pages,thumb){let now=Date.now();const doc=gid(),ev=[],at=[],notes=[],ixn=[],pd=[];
 const push=(u,f,b)=>{ev.push(R(cat(T(1,u),B(f,b))));now++},stamp=(a,b)=>cat(DD(10,now),T(11,gid()),I(a,DOC),I(a+1,now-1));
 const sh=gid();push(doc,30,cat(T(1,doc),B(2,cat(T(1,title),B(2,ec()))),B(3,cat(T(1,sh),B(2,ec()))),B(6,cat(T(1,'P'),B(2,ec()))),B(7,cat(T(1,sh),B(2,ec()))),T(9,'auto'),DD(10,now),T(11,gid()),I(13,DOC),I(14,now-1),B(17,E),B(18,E),B(19,cw2()),I(20,SV)));
 const all=pdf(pages.map(p=>({...p,...pt(p)}))),A=gid();at.push([A,all]);
 push(A,6,cat(T(1,A),T(2,A),I(5,all.length),T(6,doc),DD(10,now),T(11,gid()),B(12,cat(I(1,1),I(2,pages.length))),I(14,DOC),I(15,now-1),I(16,SV)));
 pages.forEach((p,i)=>{const k=1543.5/Math.max(p.w,p.h),pg=gid(true),pv=dec(pg),cf=gid();pd.push([pg,pv]);
  push(cf,2,cat(T(1,doc),T(2,cf),T(4,A),I(5,i+1),I(6,1),B(8,cat(F(1,p.w*k),F(2,p.h*k))),T(9,gid()),DD(10,now),T(11,gid()),B(12,cw2()),B(13,cw12()),I(15,DOC),I(16,now-1),B(17,cw12()),B(19,cw2()),I(21,SV)));
  push(pv,54,cat(T(1,doc),T(2,pv),B(3,cat(T(1,cf),B(2,ec()))),B(4,cat(T(1,'4Ka'+String(i+1).padStart(4,'0')),B(2,ec()))),DD(10,now),T(11,gid()),I(13,DOC),I(14,now-1),I(15,SV),B(17,cat(B(1,B(2,cat(B(1,col(.86667,.86667,.86667,1)),B(2,col(1,1,1,1))))),B(2,ec())))));
  const o=[];p.s.forEach((s,j)=>{const u=gid(),c=clk(2),n=j+1,v=rgb(s.c);
   o.push(R(cat(T(1,u),B(2,c),I(8,DOC),I(9,n),I(14,5381),I(16,SV))),R(B(7,cat(T(1,u),B(2,bv4(tpl(s.p.map(q=>[q[0]*k,q[1]*k,Math.max(.25,q[2]*k)])))),I(3,1),B(4,col((v>>16)/255,(v>>8&255)/255,(v&255)/255,s.hl?.4:1)),B(6,E),B(7,zi(n)),B(9,E),B(15,c),B(20,E),I(21,SV)))))});
  notes.push(['notes/'+pg,cat(...o)]);ixn.push(R(cat(T(1,pg),T(2,'notes/'+pg))))});
 push(doc,10,cat(T(1,doc),T(2,pd[0][1]),DD(10,now),T(11,gid()),I(13,DOC),I(14,now-1),I(15,SV)));
 for(const [pg] of pd)push(pg,102,cat(T(1,pg),DD(10,now),T(11,gid()),I(13,DOC),I(14,now-1),I(15,SV),T(16,doc)));
 return zip([['document.info.pb',E],['index.search.pb',E],['index.notes.pb',cat(...ixn)],...notes,['index.events.pb',cat(...ev)],['thumbnail.jpg',thumb,true],['index.attachments.pb',cat(...at.map(([u])=>R(cat(T(1,u),T(2,'attachments/'+u)))))],...at.map(([u,d])=>['attachments/'+u,d,true]),['schema.pb',I(1,SV)]])}

/* ── 화면의 글과 식을 캔버스에 옮겨 그림. r=기준 사각형, m=배율, (ox,oy)=놓을 자리 ── */
function shot(root,x,m,ox,oy){const r0=root.getBoundingClientRect(),X=v=>ox+(v-r0.left)*m,Y=v=>oy+(v-r0.top)*m,clear=c=>c==='transparent'||/^rgba.*, ?0\)$/.test(c),asc={};
 const base=(f,px)=>{const k=f;if(asc[k]==null){x.save();x.setTransform(1,0,0,1,0,0);x.font=f;const t=x.measureText('x');asc[k]=[t.fontBoundingBoxAscent??px*.9,t.fontBoundingBoxDescent??px*.25];x.restore()}return asc[k]};
 const rg=document.createRange();
 const text=(n,c)=>{const s=n.data;if(!s.trim()||clear(c.color)||c.visibility==='hidden')return;const px=parseFloat(c.fontSize),f=`${c.fontStyle} ${c.fontWeight} ${px}px ${c.fontFamily}`,[a,d]=base(f,px);x.fillStyle=c.color;x.font=`${c.fontStyle} ${c.fontWeight} ${px*m}px ${c.fontFamily}`;x.textBaseline='alphabetic';x.textAlign='left';
  let i=0;for(const ch of s){rg.setStart(n,i);rg.setEnd(n,i+=ch.length);if(!ch.trim())continue;const q=rg.getClientRects()[0];if(!q||!q.width&&!/\p{M}/u.test(ch)&&!q.height)continue;x.fillText(ch,X(q.left),Y(q.top+(q.height-a-d)/2+a))}};
 const vec=(e,c)=>{const M=e.getScreenCTM?.();if(!M)return;const t=e.tagName.toLowerCase(),v=k=>e[k]?.baseVal?.value||0;let p;
  if(t==='path')p=new Path2D(e.getAttribute('d'));else if(t==='line'){p=new Path2D();p.moveTo(v('x1'),v('y1'));p.lineTo(v('x2'),v('y2'))}else if(t==='rect'){p=new Path2D();p.rect(v('x'),v('y'),v('width'),v('height'))}
  else if(t==='circle'||t==='ellipse'){p=new Path2D();p.ellipse(v('cx'),v('cy'),v(t==='circle'?'r':'rx'),v(t==='circle'?'r':'ry'),0,0,7)}else if(t==='polyline'||t==='polygon'){p=new Path2D();[...e.points].forEach((q,i)=>i?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y));if(t==='polygon')p.closePath()}
  x.save();x.translate(ox-r0.left*m,oy-r0.top*m);x.scale(m,m);x.transform(M.a,M.b,M.c,M.d,M.e,M.f);
  if(t==='text'){x.font=`${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;x.fillStyle=c.fill;x.textBaseline='alphabetic';let i=0;for(const ch of e.textContent){if(ch.trim())try{const q=e.getStartPositionOfChar(i);x.fillText(ch,q.x,q.y)}catch{}i+=ch.length}}
  else if(p){if(c.fill!=='none'&&t!=='line'){x.fillStyle=c.fill;x.globalAlpha=+c.fillOpacity;x.fill(p,c.fillRule)}if(c.stroke!=='none'){x.globalAlpha=1;x.strokeStyle=c.stroke;x.lineWidth=parseFloat(c.strokeWidth);x.lineJoin=c.strokeLinejoin;x.lineCap=c.strokeLinecap;const d=c.strokeDasharray;if(d!=='none')x.setLineDash(d.split(/[ ,]+/).map(parseFloat));x.stroke(p)}}
  x.restore()};
 const walk=e=>{const c=getComputedStyle(e);if(c.display==='none'||e.classList?.contains('katex-mathml')||e.tagName==='BUTTON')return;
  if(e instanceof SVGElement&&e.tagName!=='svg'){vec(e,c);if(e.tagName!=='text')for(const k of e.children)walk(k);return}
  const q=e.getBoundingClientRect();
  if(e.tagName==='svg'){x.save();if(c.overflow!=='visible'){const h=e.closest('.hide-tail,.stretchy')?.getBoundingClientRect()||q,l=Math.max(q.left,h.left),r=Math.min(q.right,h.right);x.beginPath();x.rect(X(l),Y(q.top),(r-l)*m,q.height*m);x.clip()}for(const k of e.children)walk(k);x.restore();return}
  if(e.tagName==='IMG'){if(e.complete&&e.naturalWidth)x.drawImage(e,X(q.left),Y(q.top),q.width*m,q.height*m);return}
  if(!clear(c.backgroundColor)){x.fillStyle=c.backgroundColor;x.fillRect(X(q.left),Y(q.top),q.width*m,q.height*m)}
  if(c.borderTopLeftRadius==='50%'&&parseFloat(c.borderTopWidth)&&c.visibility!=='hidden'){const b=parseFloat(c.borderTopWidth)*m;x.strokeStyle=c.borderTopColor;x.lineWidth=b;x.beginPath();x.ellipse(X(q.left+q.width/2),Y(q.top+q.height/2),q.width*m/2-b/2,q.height*m/2-b/2,0,0,7);x.stroke()}
  else if(c.visibility!=='hidden')for(const [k,l,t,w,h] of[['Top',q.left,q.top,q.width,0],['Bottom',q.left,q.bottom,q.width,0],['Left',q.left,q.top,0,q.height],['Right',q.right,q.top,0,q.height]]){const b=parseFloat(c[`border${k}Width`]),s=c[`border${k}Style`],o=c[`border${k}Color`];if(!b||s==='none'||s==='hidden'||clear(o))continue;x.fillStyle=o;
   w?x.fillRect(X(l),Y(k==='Top'?t:t-b),w*m,Math.max(1,b*m)):x.fillRect(X(k==='Left'?l:l-b),Y(t),Math.max(1,b*m),h*m)}
  for(const k of e.childNodes)k.nodeType===3?text(k,c):k.nodeType===1&&walk(k)};
 walk(root)}
const jpeg=async(c,q=.9)=>new Uint8Array(await(await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('canvas')),'image/jpeg',q))).arrayBuffer());
return{sdocx,goodnotes,pdf:l=>pdf(l.map(p=>({...p,...pt(p)}))),shot,jpeg}})();
