import {category,geometry,pair,number,count,positive,color,angle,center,sequence,deg,tau,pt,polar,shape,assert,limit,
  graphLimits,allPoints,wholePath,bounds,place,mapGeometry,copies,size,mix,resample,choices} from './kit.js';
import {pointBounds} from '../polygons.js';
import {offsetMiter,cumulativeLengths} from '../polyline.js';

const paint=category('面と線の模様'),modify=category('複製・変形');
const spacing=positive('間隔',14);
const direction={dx:number('移動 X',26),dy:number('移動 Y',18)};
const hatchFields={geometry,spacing,angle:number('角度 °',-35)};
const stroke=color('色','#175a71');
const tileCount=count('個数',6,64);
function checked(list){assert(list.length,'出力が空です。間隔や輪郭を確認してください。');return list;}

// Scan in rotated coordinates. Half-open edges count a shared vertex only once.
// Sorting the intersections across all closed contours preserves even-odd holes.
function scan(p,dots){
  assert(p.geometry.every(s=>s.closed),'閉じた輪郭を接続してください。');
  const o=bounds(p.geometry),c=Math.cos(p.angle*deg),s=Math.sin(p.angle*deg);
  const world=(x,y)=>pt(o.x+c*x-s*y,o.y+s*x+c*y);
  const contours=mapGeometry(p.geometry,v=>pt((v.x-o.x)*c+(v.y-o.y)*s,(v.y-o.y)*c-(v.x-o.x)*s));
  const box=pointBounds({points:allPoints(contours)}),result=[];
  const step=p.spacing*(dots?Math.sqrt(3)/2:1);
  const rows=Math.max(1,Math.floor(box.height/step));
  limit(rows,4096);limit(size(contours)*rows,650000);
  for(let row=0;row<rows;row++){
    const y=box.y+box.height/2+(row-(rows-1)/2)*step;
    const hits=[];
    for(const {points:a} of contours)for(let j=0;j<a.length;j++){
      const b=a[j],d=a[(j+1)%a.length];
      if((b.y>y)!==(d.y>y))hits.push(b.x+(d.x-b.x)*((y-b.y)/(d.y-b.y)));
    }
    hits.sort((a,b)=>a-b);
    for(let i=0;i+1<hits.length;i+=2){
      const l=hits[i],r=hits[i+1];
      if(r-l<=1e-9)continue;
      if(dots){
        const offset=(row%2)*p.spacing/2,start=Math.ceil((l-offset)/p.spacing),end=Math.ceil((r-offset)/p.spacing);
        limit(result.length+end-start);
        for(let k=start;k<end;k++)result.push(world(k*p.spacing+offset,y));
      }else{
        limit(result.length+1,graphLimits.shapes);
        result.push({...shape([world(l,y),world(r,y)],false),stroke:p.stroke,width:p.width});
      }
    }
  }
  return checked(result);
}
function shifted(list,dx,dy){return mapGeometry(list,v=>pt(v.x+dx,v.y+dy));}
function onCurve(p){
  assert(p.b.length===1,'図形 B には基準線を1本だけ指定してください。');
  const a=wholePath(p.b[0]).filter((v,i,list)=>!i||v.x!==list[i-1].x||v.y!==list[i-1].y);
  const lengths=cumulativeLengths({points:a}),total=lengths.at(-1),box=pointBounds({points:allPoints(p.a)});
  assert(total&&box.width,'基準線に長さ、図形 A に幅が必要です。');
  return mapGeometry(p.a,v=>{
    const d=total*(v.x-box.x)/box.width;
    let lo=0,hi=a.length-1;
    while(hi-lo>1){
      const i=Math.floor((lo+hi)/2);
      if(lengths[i]<d)lo=i;else hi=i;
    }
    const b=a[lo],c=a[hi],w=mix(b,c,(d-lengths[lo])/(lengths[hi]-lengths[lo]));
    return polar(w,(v.y-box.y-box.height/2)*p.scale,Math.atan2(c.y-b.y,c.x-b.x)+Math.PI/2);
  });
}
export const effects={
  hatch:paint('平行線で塗る',{...hatchFields,stroke,width:positive('線幅',1.5)},p=>scan(p,false),
    '全ての閉じた輪郭を偶奇規則で走査します。穴のある輪郭にも使えます。'),
  stipple:category('面と線の模様','points')('内側に六角格子',hatchFields,p=>scan(p,true),
    '閉じた輪郭の内側に千鳥状の点を置きます。穴の内側には置きません。'),
  offsetStack:paint('平行な輪郭を重ねる',{geometry,count:tileCount,gap:number('間隔',6)},p=>
    copies(p.geometry,p.count,(_,i)=>p.geometry.map(s=>{
      const line=offsetMiter({points:s.points,closed:s.closed,amount:p.gap*i,miterLimit:12});
      assert(line,'鋭い角や折り返しを確認してください。');
      return {...s,points:line.points,fill:'none'};
    })),'元の形を含めて平行な輪郭線を並べます。自己交差は取り除きません。'),
  kaleidoscope:modify('万華鏡',{geometry,...center,count:tileCount,angle},p=>
    copies(p.geometry,2*p.count,(_,i)=>{
      const turn=tau*Math.floor(i/2)/p.count;
      return mapGeometry(p.geometry,v=>{
        const a=Math.atan2(v.y-p.y,v.x-p.x);
        return polar(p,Math.hypot(v.x-p.x,v.y-p.y),turn+(i%2?2*p.angle*deg-a:a));
      });
    }),'中心の周りに原画とその鏡像を繰り返します。中心から少し離れたところに原画を置いてください。'),
  extrude:paint('押し出し風の側面',{geometry,...direction,side:color('側面色','#17375e')},p=>{
    const sides=[];
    limit(size(p.geometry)+p.geometry.length,graphLimits.shapes);
    for(const s of p.geometry){
      const a=wholePath(s);
      for(let i=1;i<a.length;i++){
        const u=a[i-1],v=a[i];
        sides.push({...shape([u,v,pt(v.x+p.dx,v.y+p.dy),pt(u.x+p.dx,u.y+p.dy)]),fill:p.side,opacity:.8,stroke:'none'});
      }
    }
    return [...sides,...p.geometry];
  },'各辺を平行移動した先まで四角形でつなぐ2D効果です。隠面処理は行いません。'),
  shadow:paint('影を付ける',{geometry,...direction,ink:color('影の色','#233552'),opacity:number('塗り %',40,0,100)},p=>{
    limit(size(p.geometry)*2);limit(2*p.geometry.length,graphLimits.shapes);
    const back=shifted(p.geometry,p.dx,p.dy).map(s=>({...s,fill:s.fill==='none'?'none':p.ink,
      stroke:s.stroke==='none'?'none':p.ink,opacity:p.opacity/100}));
    return [...back,...p.geometry];
  }),
  arcWarp:modify('円弧に曲げる',{geometry,turn:number('曲げ角 °',135,-360,360)},p=>{
    const o=bounds(p.geometry),box=pointBounds({points:allPoints(p.geometry)});
    if(!p.turn||!box.width)return p.geometry;
    const r=box.width/(p.turn*deg);
    return mapGeometry(p.geometry,v=>{
      const a=(v.x-o.x)/r,y=v.y-o.y;
      return pt(o.x+(r-y)*Math.sin(a),o.y+2*r*Math.sin(a/2)**2+y*Math.cos(a));
    });
  },'辺を細分化してからつなぐと滑らかに曲がります。'),
  perspective:modify('遠近変形',{geometry,tiltX:number('横の傾き',.25,-1,1),tiltY:number('縦の傾き',.45,-1,1)},p=>{
    const o=bounds(p.geometry),box=pointBounds({points:allPoints(p.geometry)});
    return mapGeometry(p.geometry,v=>{
      const x=v.x-o.x,y=v.y-o.y,d=1+p.tiltX*x/(box.width||1)+p.tiltY*y/(box.height||1);
      assert(d>1e-5,'傾きを小さくしてください。');
      return pt(o.x+x/d,o.y+y/d);
    });
  }),
  fitBox:modify('枠内に収める',{geometry,...center,w:positive('幅',420),h:positive('高さ',300),
    mode:choices('倍率',{fit:'縦横比を維持',stretch:'枠に合わせる'},'fit')},p=>{
    const o=bounds(p.geometry),box=pointBounds({points:allPoints(p.geometry)});
    assert(box.width||box.height,'大きさのある図形を指定してください。');
    const x=p.w/box.width,y=p.h/box.height,k=Math.min(x,y);
    return p.mode==='fit'?place(p.geometry,o,p,0,k):place(p.geometry,o,p,0,box.width?x:1,box.height?y:1);
  }),
  tween:modify('輪郭の中間形',{...pair,count:count('両端を含む',8,128,2),steps:count('頂点数',96,512,3)},p=>{
    assert(p.a.length===1&&p.b.length===1&&p.a[0].closed===p.b[0].closed,'同じ開閉状態の輪郭を1本ずつつないでください。');
    limit(p.count*p.steps);
    const a=resample(p.a[0],p.steps),b=resample(p.b[0],p.steps);
    return sequence(p.count,i=>({...p.a[0],points:a.map((v,j)=>mix(v,b[j],i/(p.count-1)))}));
  },'輪郭の始点と向きをそろえてください。両端を等間隔に取り直し、対応する頂点を補間します。'),
  explode:modify('図形を中心から離す',{geometry,scale:number('間隔倍率',1.5)},p=>{
    const o=bounds(p.geometry);
    return p.geometry.map(s=>{
      const v=bounds([s]);
      return shifted([s],(v.x-o.x)*(p.scale-1),(v.y-o.y)*(p.scale-1))[0];
    });
  },'それぞれの大きさを保ったまま、中心からの距離を変えます。'),
  followPath:modify('線に沿って曲げる',{...pair,scale:number('厚み倍率',1)},onCurve,
    'Aの左端から右端をBの始点から終点に対応させます。Aの辺を細分化すると曲げ方が滑らかになります。')
};
