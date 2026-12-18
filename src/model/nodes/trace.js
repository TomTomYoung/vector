// Pixel segmentation and outline tracing. No DOM, image URL or file data in
// the result. Indices address pixel corners, so holes share grid boundaries.
const transparent=-1;
function distance(a,b){
  const x=a[0]-b[0],y=a[1]-b[1],z=a[2]-b[2],w=a[3]-b[3];
  return x*x+y*y+z*z+w*w;
}
function closest(pixel,palette){
  let d=Infinity,id=0;
  for(let j=0;j<palette.length;j++){
    const next=distance(pixel,palette[j]);
    if(next<d){d=next;id=j;}
  }
  return id;
}
export function quantize(data,k){
  // Four channels at 5/5/5/3 bits bound the work even for photographs.
  const bins=new Int32Array(1<<18),colors=[];
  const index=new Int32Array(data.length/4);
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
    if(a<16){index[i/4]=transparent;continue;}
    const code=(r>>3)<<13|(g>>3)<<8|(b>>3)<<3|(a>>5);
    let id=bins[code]-1;
    if(id<0){
      id=colors.length;bins[code]=id+1;
      colors.push([0,0,0,0,0]);
    }
    const c=colors[id];
    c[0]+=r;c[1]+=g;c[2]+=b;c[3]+=a;c[4]++;
    index[i/4]=id;
  }
  if(!colors.length)throw Error('画像に表示できる色がありません。');
  for(const c of colors)for(let j=0;j<4;j++)c[j]/=c[4];
  const palette=[],gaps=new Float64Array(colors.length).fill(Infinity);
  let best=colors.reduce((a,b)=>a[4]>b[4]?a:b);
  while(palette.length<k){
    palette.push(best.slice(0,4));
    const last=palette.at(-1);
    let score=0;
    for(let i=0;i<colors.length;i++){
      const c=colors[i];
      gaps[i]=Math.min(gaps[i],distance(c,last));
      const next=gaps[i]*Math.sqrt(c[4]);
      if(next>score){score=next;best=c;}
    }
    if(!score)break;
  }
  const ids=new Int16Array(colors.length);
  for(let pass=0;pass<9;pass++){
    const sums=palette.map(()=>[0,0,0,0,0]);
    let changed=false;
    for(let i=0;i<colors.length;i++){
      const c=colors[i],id=closest(c,palette);
      if(id!==ids[i])changed=true;
      ids[i]=id;
      const s=sums[id];
      for(let j=0;j<4;j++)s[j]+=c[j]*c[4];
      s[4]+=c[4];
    }
    for(let i=0;i<sums.length;i++){
      const s=sums[i];
      if(s[4])palette[i]=s.slice(0,4).map(x=>x/s[4]);
    }
    if(!changed)break;
  }
  const labels=new Int16Array(index.length);
  for(let i=0;i<index.length;i++)labels[i]=index[i]<0?transparent:ids[index[i]];
  return {labels,palette};
}

// Merge tiny connected islands into their most common neighbour. Do not
// paint across transparent pixels, even for a small hole in a solid area.
export function denoise(labels,w,h,n,min){
  if(min<=1)return;
  const seen=new Uint8Array(labels.length),queue=new Int32Array(labels.length);
  const counts=new Int32Array(n);
  for(let i=0;i<labels.length;i++){
    const id=labels[i];
    if(id<0||seen[i])continue;
    let head=0,tail=1,neighbor=id;
    seen[i]=1;queue[0]=i;counts.fill(0);
    function visit(j){
      const c=labels[j];
      if(c<0)return;
      if(c!==id){if(++counts[c]>counts[neighbor])neighbor=c;}
      else if(!seen[j]){queue[tail++]=j;seen[j]=1;}
    }
    while(head<tail){
      const j=queue[head++];
      if(j%w)visit(j-1);
      if(j%w!==w-1)visit(j+1);
      if(j>=w)visit(j-w);
      if(j<w*(h-1))visit(j+w);
    }
    if(tail<min)for(let j=0;j<tail;j++)labels[queue[j]]=neighbor;
  }
}
export function loops(labels,w,h,palette){
  const flags=new Uint8Array(w*h),layers=palette.map(()=>({count:0,rings:[]}));
  for(let i=0;i<flags.length;i++){
    const id=labels[i];
    if(id<0)continue;
    layers[id].count++;
    if(i<w||labels[i-w]!==id)flags[i]|=1;
    if(i%w===w-1||labels[i+1]!==id)flags[i]|=2;
    if(i>=w*(h-1)||labels[i+w]!==id)flags[i]|=4;
    if(i%w===0||labels[i-1]!==id)flags[i]|=8;
  }
  const dx=[1,0,-1,0],dy=[0,1,0,-1],sx=[0,1,1,0],sy=[0,0,1,1];
  let complexity=0;
  for(let i=0;i<flags.length;i++)while(flags[i]){
    const id=labels[i];
    let dir=31-Math.clz32(flags[i]),cursor=i;
    const x0=i%w+sx[dir],y0=Math.floor(i/w)+sy[dir],ring=[x0,y0];
    let x=x0,y=y0;
    for(;;){
      flags[cursor]&=~(1<<dir);
      x+=dx[dir];y+=dy[dir];
      if(x===x0&&y===y0)break;
      // Keep the region on the right. At a diagonal contact, turn right
      // first so that two touching components do not become a figure eight.
      let found=false;
      for(let turn=1;turn>=-1;turn--){
        const next=(dir+turn+4)%4,u=x-sx[next],v=y-sy[next];
        if(u<0||u>=w||v<0||v>=h)continue;
        const j=v*w+u;
        if(labels[j]!==id||!(flags[j]&(1<<next)))continue;
        if(next!==dir)ring.push(x,y);
        cursor=j;dir=next;found=true;break;
      }
      if(!found)throw Error('輪郭が閉じません。');
    }
    // A scan may enter an edge in the middle. Remove this extra point
    // only when the edge continues straight through the loop closure.
    if((ring[0]===ring[2]&&ring[0]===ring.at(-2))||(ring[1]===ring[3]&&ring[1]===ring.at(-1)))ring.splice(0,2);
    complexity+=ring.length;
    if(complexity>2000000)throw Error('細部が多すぎます。解像度か色数を下げてください。');
    layers[id].rings.push(ring);
  }
  return layers;
}

// Iterative Douglas-Peucker. Start from two separated vertices on the
// closed outline. Keep the three corners of even the smallest triangle.
export function simplify(r,epsilon){
  const len=r.length;
  if(len<=8||!epsilon)return r;
  let far=0,max=-1;
  for(let i=2;i<len;i+=2){
    const d=(r[i]-r[0])**2+(r[i+1]-r[1])**2;
    if(d>max){max=d;far=i;}
  }
  const stack=[far,len,0,far],keep=new Uint8Array(len);
  let largest=-1,third=-1;
  while(stack.length){
    const end=stack.pop(),start=stack.pop();
    keep[start]=1;
    const x=r[start],y=r[start+1],dx=r[end%len]-x,dy=r[end%len+1]-y;
    const d=dx*dx+dy*dy||1;
    let best=0,index=-1;
    for(let i=start+2;i<end;i+=2){
      const u=r[i]-x,v=r[i+1]-y,t=Math.max(0,Math.min(1,(u*dx+v*dy)/d));
      const a=(u-dx*t)**2+(v-dy*t)**2;
      if(a>best){best=a;index=i;}
    }
    if(best>largest&&index>=0){largest=best;third=index;}
    if(best>epsilon*epsilon)stack.push(start,index,index,end);
  }
  if(third>=0)keep[third]=1;
  const out=[];
  for(let j=0;j<len;j+=2)if(keep[j])out.push(r[j],r[j+1]);
  return out;
}
export function traceImage({data,width:w,height:h},{colors=24,minArea=6,tolerance=.85,budget=57000,details=false}={}){
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>4200000||data?.length!==w*h*4||
     !Number.isInteger(colors)||colors<1||colors>40||!Number.isInteger(minArea)||minArea<1||minArea>512||
     !Number.isFinite(tolerance)||tolerance<0||tolerance>10||!Number.isInteger(budget)||budget<3||budget>60000)
    throw Error('画像サイズか分解の設定を確認してください。');
  const {labels,palette}=quantize(data,colors);
  let regions,cleanup=minArea;
  for(let attempt=0;attempt<6;attempt++){
    denoise(labels,w,h,palette.length,cleanup);
    try{regions=loops(labels,w,h,palette);}
    catch(e){if(attempt===5)throw e;regions=null;}
    if(regions&&regions.reduce((a,r)=>a+r.rings.length,0)<=budget/13)break;
    if(attempt<5)cleanup=Math.max(2,Math.ceil(cleanup*1.85));
  }
  if(!regions)throw Error('解像度か色数を下げてください。');
  const accents=details?traceDetails(data,w,h):[];
  const accentCount=accents.reduce((n,l)=>n+l.paths.reduce((a,r)=>a+r.length/2,0),0);
  for(let pass=0;pass<9;pass++){
    const epsilon=pass?Math.max(.6,tolerance)*1.37**pass:tolerance;
    let count=accentCount;
    const layers=regions.map(({count:area,rings},i)=>{
      const c=palette[i];
      const ink='#'+c.slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
      const paths=rings.map(r=>{
        const path=simplify(r,epsilon);
        count+=path.length/2;
        return path;
      });
      return {ink,opacity:Math.round(c[3]*1000/255)/10,area,paths};
    }).filter(l=>l.paths.length).sort((a,b)=>b.area-a.area);
    if(count<=budget&&layers.every(l=>l.paths.reduce((a,r)=>a+r.length/2,0)<=32768)){
      return {width:w,height:h,count,layers:layers.concat(accents),epsilon,cleanup};
    }
  }
  throw Error('輪郭が多すぎます。色数を減らすか「細部の整理」を強めてください。');
}

// Thin light and dark strokes can disappear when two neighbouring colours
// are merged. Extract opposite-signed local contrast on four axes.
function traceDetails(data,w,h){
  const lum=new Uint8Array(w*h),labels=new Int16Array(w*h).fill(-1);
  for(let i=0;i<lum.length;i++)lum[i]=(data[4*i]*3+data[4*i+1]*6+data[4*i+2])/10;
  const steps=[2,w*2,w*2-2,w*2+2];
  const sums=Array.from({length:3},()=>[0,0,0,0]);
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
    const i=y*w+x;
    if(data[i*4+3]<220)continue;
    const v=lum[i];
    let light=0,dark=0;
    for(const j of steps){
      const a=lum[i-j]-v,b=lum[i+j]-v;
      dark=Math.max(dark,Math.min(a,b));light=Math.max(light,Math.min(-a,-b));
    }
    const id=dark>=30?(data[i*4]>data[i*4+2]?1:0):light>=25&&v>=195?2:-1;
    if(id<0)continue;
    labels[i]=id;
    for(let j=0;j<3;j++)sums[id][j]+=data[i*4+j];
    sums[id][3]++;
  }
  if(sums.reduce((n,c)=>n+c[3],0)>180000)return [];
  const layers=[];
  for(const [id,{rings}] of loops(labels,w,h,sums).entries()){
    const paths=[];
    let remaining=[9500,3500,4200][id];
    for(const r of rings.sort((a,b)=>b.length-a.length)){
      if(r.length<12&&!r.some((a,j)=>Math.abs(a-r[j%2])>=3))continue;
      const path=simplify(r,.74);
      if(remaining<path.length/2)continue;
      remaining-=path.length/2;paths.push(path);
    }
    if(!paths.length)continue;
    const c=sums[id];
    const ink='#'+c.slice(0,3).map(v=>Math.round(v/c[3]).toString(16).padStart(2,'0')).join('');
    layers.push({ink,opacity:id===2?93:83,detail:true,paths});
  }
  return layers;
}
