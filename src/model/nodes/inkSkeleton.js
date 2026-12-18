// Binary stroke tracing in a worker. Use a one-pixel border so strokes
// touching the bitmap edge have the same neighborhood as interior strokes.
function binary({width:w,height:h,data},method,threshold){
  const stride=w+2,out=new Uint8Array(stride*(h+2));
  const luminance=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++){
    const j=4*i,a=data[j+3]/255;
    const value=.2126*data[j]+.7152*data[j+1]+.0722*data[j+2];
    luminance[i]=Math.round(method==='alpha'?data[j+3]:method==='light'?a*value:a*value+255*(1-a));
  }
  let sum;
  if(method==='contrast'){
    sum=new Int32Array((w+1)*(h+1));
    for(let y=0;y<h;y++){
      let row=0;
      for(let x=0;x<w;x++){
        row+=luminance[y*w+x];
        sum[(y+1)*(w+1)+x+1]=row+sum[y*(w+1)+x+1];
      }
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=luminance[y*w+x];
    let ink=method==='dark'?v<=threshold:v>=threshold;
    if(sum){
      const l=Math.max(0,x-8),r=Math.min(w,x+9),a=Math.max(0,y-8),b=Math.min(h,y+9);
      const mean=(sum[b*(w+1)+r]-sum[b*(w+1)+l]-sum[a*(w+1)+r]+sum[a*(w+1)+l])/((b-a)*(r-l));
      ink=mean-v>=threshold;
    }
    if(ink&&data[4*(w*y+x)+3]>=8)out[(y+1)*stride+x+1]=1;
  }
  return out;
}

// Two parallel deletion passes (Zhang-Suen). Only pixels bordering
// background can change; carry that frontier over to the next pass.
function thin(mask,stride){
  const s=mask.slice(),offsets=[-stride,1-stride,1,stride+1,stride,stride-1,-1,-stride-1];
  let queue=[],next=[];
  const queued=new Uint8Array(s.length);
  for(let i=stride;i<s.length-stride;i++)if(s[i]&&(!s[i-1]||!s[i+1]||!s[i-stride]||!s[i+stride])){
    queue.push(i);queued[i]=1;
  }
  const remove=[];
  for(let pass=0,unchanged=0;unchanged<2;pass++){
    remove.length=0;
    for(const i of queue){
      const n=s[i-stride],e=s[i+1],w=s[i-1],b=s[i+stride];
      if(pass%2?n*e*w||n*b*w:n*e*b||e*b*w)continue;
      let count=0,starts=0,prev=s[i-stride-1];
      for(const d of offsets){
        const v=s[i+d];
        count+=v;
        if(!prev&&v)starts++;
        prev=v;
      }
      if(count>=2&&count<=6&&starts===1)remove.push(i);
    }
    unchanged=remove.length?0:unchanged+1;
    for(const i of remove)s[i]=0;
    next.length=0;
    for(const i of queue)if(s[i])next.push(i);
    for(const i of remove)for(const d of offsets){
      if(s[i+d]&&!queued[i+d]){next.push(i+d);queued[i+d]=1;}
    }
    [queue,next]=[next,queue];
  }
  return s;
}

function splitBranches(s,w,minLength){
  const d=[1,w+1,w,w-1,-1,-w-1,-w,1-w];
  const links=new Uint8Array(s.length),degree=new Uint8Array(s.length);
  let pixels=0;
  for(let i=0;i<s.length;i++)if(s[i]){
    if(++pixels>240000)throw Error('線が密集しています。解像度を下げるか抽出条件を変えてください。');
    for(let k=0;k<8;k++){
      // Do not create a tiny triangular cycle around each staircase corner.
      if(!s[i+d[k]]||(k%2&&(s[i+d[k-1]]||s[i+d[(k+1)%8]])))continue;
      links[i]|=1<<k;degree[i]++;
    }
  }
  const pos=i=>({x:i%w-.5,y:Math.floor(i/w)-.5});
  const junction=new Map();
  let junctions=0;
  for(let i=0;i<s.length;i++)if(degree[i]>2&&!junction.has(i)){
    const cluster=[i],c={x:0,y:0};junction.set(i,c);junctions++;
    for(const j of cluster){
      const p=pos(j);c.x+=p.x;c.y+=p.y;
      for(let k=0;k<8;k++)if(links[j]&(1<<k)){
        const t=j+d[k];
        if(degree[t]>2&&!junction.has(t)){junction.set(t,c);cluster.push(t);}
      }
    }
    c.x/=cluster.length;c.y/=cluster.length;
  }
  const paths=[];
  function follow(start){
    let i=start,length=0;
    const ps=[junction.get(i)??pos(i)];
    while(links[i]){
      const k=31-Math.clz32(links[i]);
      links[i]&=~(1<<k);
      i+=d[k];links[i]&=~(1<<((k+4)%8));
      const p=junction.get(i)??pos(i),q=ps.at(-1);
      length+=Math.hypot(p.x-q.x,p.y-q.y);
      ps.push(p);
      if(degree[i]!==2||i===start)break;
    }
    if(length>=minLength)paths.push({ps,length,start:degree[start]===1,end:degree[i]===1,loop:start===i});
  }
  for(let i=0;i<s.length;i++)if(degree[i]!==2)while(links[i])follow(i);
  for(let i=0;i<s.length;i++)if(links[i])follow(i);
  return {paths:paths.sort((a,b)=>b.length-a.length),junctions};
}

// Split a polyline at its worst residual first, then turn the retained
// anchors into a bounded cubic spline with chord-scaled tangent handles.
function anchors(ps,error){
  const next=(a,b)=>{
    let peak=error**2,k;
    const u=ps[a],v=ps[b],dx=v.x-u.x,dy=v.y-u.y,den=dx*dx+dy*dy||1;
    for(let i=a+1;i<b;i++){
      const x=ps[i].x-u.x,y=ps[i].y-u.y;
      const t=Math.max(0,Math.min(1,(x*dx+y*dy)/den));
      const d=(x-t*dx)**2+(y-t*dy)**2;
      if(d>peak){peak=d;k=i;}
    }
    return {a,b,peak,k};
  };
  const pieces=[next(0,ps.length-1)];
  while(pieces.length<48){
    let index=-1;
    for(let i=0;i<pieces.length;i++)if(pieces[i].k&&(index<0||pieces[i].peak>pieces[index].peak))index=i;
    if(index<0)break;
    const {a,b,k}=pieces[index];
    pieces.splice(index,1,next(a,k),next(k,b));
  }
  return [...pieces.map(p=>ps[p.a]),ps.at(-1)];
}
const round=x=>+x.toFixed(3);
function fit(ps,loop,error){
  const a=anchors(ps,loop?Math.min(error,.65):error),last=a.length-1;
  const controls=[round(a[0].x),round(a[0].y)];
  const tangent=i=>{
    const v=a[i+1]??(loop?a[1]:a[i]),u=a[i-1]??(loop?a[last-1]:a[i]);
    const len=Math.hypot(v.x-u.x,v.y-u.y)||1;
    return [(v.x-u.x)/len,(v.y-u.y)/len];
  };
  for(let i=1;i<=last;i++){
    const p=a[i-1],q=a[i],r=Math.hypot(p.x-q.x,p.y-q.y)/3;
    const [dx,dy]=tangent(i-1),[ex,ey]=tangent(i);
    controls.push(round(p.x+dx*r),round(p.y+dy*r),round(q.x-ex*r),round(q.y-ey*r),round(q.x),round(q.y));
  }
  return controls;
}

function sampleBranch(path,image,mask,error){
  const {ps,length,loop}=path,{width:w,height:h,data}=image;
  const n=Math.max(9,Math.min(65,Math.ceil(length/5)+1));
  const points=[];
  const cum=[0];
  for(let i=1;i<ps.length;i++)cum.push(cum[i-1]+Math.hypot(ps[i].x-ps[i-1].x,ps[i].y-ps[i-1].y));
  let j=1;
  for(let i=0;i<n;i++){
    const t=i*length/(n-1);
    while(j<ps.length-1&&cum[j]<t)j++;
    const f=(t-cum[j-1])/(cum[j]-cum[j-1]||1);
    points.push({x:ps[j-1].x+(ps[j].x-ps[j-1].x)*f,y:ps[j-1].y+(ps[j].y-ps[j-1].y)*f});
  }
  const left=[],right=[],colors=[],alpha=[];
  const ink=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&mask[(Math.floor(y)+1)*(w+2)+Math.floor(x)+1];
  const ray=(p,dx,dy)=>{
    let d=.125;
    while(d<256&&ink(p.x+dx*d,p.y+dy*d))d+=.25;
    return Math.max(.125,d-.125);
  };
  for(let i=0;i<n;i++){
    const p=points[i],a=points[i-1]??(loop?points[n-2]:p),b=points[i+1]??(loop?points[1]:p);
    const angle=Math.atan2(b.y-a.y,b.x-a.x),dx=Math.cos(angle),dy=Math.sin(angle);
    // At a fork use the width just inside the branch. A ray at the
    // exact junction could run all the way down an adjacent stroke.
    left.push(ray(p,dy,-dx));right.push(ray(p,-dy,dx));
    const x=Math.max(0,Math.min(w-1,Math.floor(p.x))),y=Math.max(0,Math.min(h-1,Math.floor(p.y)));
    const k=4*(w*y+x);
    colors.push('#'+[0,1,2].map(c=>data[k+c].toString(16).padStart(2,'0')).join(''));
    alpha.push(round(data[k+3]/255));
  }
  // Clamp local spikes at junctions and smooth pixel stair steps.
  for(const values of [left,right]){
    const raw=values.slice();
    for(let i=0;i<n;i++){
      const local=raw.slice(Math.max(0,i-2),i+3).sort((a,b)=>a-b);
      const med=local[Math.floor(local.length/2)];
      values[i]=round(Math.min(med*1.6,.5*raw[i]+.25*((raw[i-1]??raw[i])+(raw[i+1]??raw[i]))));
    }
    if(loop)values[0]=values[n-1]=round((values[0]+values[n-1])/2);
    if(!path.start&&!loop)values[0]=values[1]=values[2];
    if(!path.end&&!loop)values[n-1]=values[n-2]=values[n-3];
  }
  // Recover the extent lost to thinning at free endpoints.
  for(const i of [0,n-1]){
    if(i===0?!path.start:!path.end)continue;
    const p=points[i],q=points[i===0?1:n-2],d=Math.hypot(p.x-q.x,p.y-q.y)||1;
    const x=(p.x-q.x)/d,y=(p.y-q.y)/d;
    const extra=Math.min(ray(p,x,y),Math.max(left[i],right[i])*1.4);
    p.x+=x*extra;p.y+=y*extra;
    ps[i===0?0:ps.length-1]=p;
  }
  const controls=fit(ps,loop,error);
  return {controls,left,right,colors,alpha,length:round(length),loop};
}
export function traceStrokes(image,{method='dark',threshold=128,minLength=6,error=1.3}={}){
  const {width:w,height:h,data}=image;
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2000||h>2000||data.length!==4*w*h)
    throw Error('画像のサイズを確認してください。');
  if(!['dark','light','contrast','alpha'].includes(method)||!Number.isFinite(threshold)||threshold<1||threshold>254||
     !Number.isFinite(minLength)||minLength<1||!Number.isFinite(error)||error<=0)throw Error('線の抽出条件を確認してください。');
  const mask=binary(image,method,threshold);
  const {paths,junctions}=splitBranches(thin(mask,w+2),w+2,minLength);
  if(!paths.length)throw Error('十分な長さの線が見つかりません。抽出方法、しきい値、最短の長さを調整してください。');
  const branches=paths.slice(0,1024).map(path=>sampleBranch(path,image,mask,error));
  return {width:w,height:h,branches,junctions,count:paths.length};
}
