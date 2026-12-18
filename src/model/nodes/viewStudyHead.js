// Each drawing below expands once into ordinary penPaths, shading and joins.
// Reference coordinates in a local frame (Y down). Matching path indices
// denote the same anatomical feature, never the same SVG paint order by chance.
// angle, cheeks L/R, chin, near & far eye X/radius, nose, lip, ear, part, lock
const references=[
  [0,  -86,86,  0, 36,21,-36,21,   0,  0,88,  0, 76],
  [38, -89,66,-46, -6,21,-69,14, -55,-50,63,-26, 38],
  [67, -90,40,-67,-42,18,-85, 3, -87,-77,28,-53, 13],
  [90, -88,18,-71,-61,12,-89, 0,-101,-85, 1,-68, -6],
  [112,-88,-8,-70,-81, 2,-88, 0, -94,-86,-30,-72,-34],
  [132,-86,-46,-67,-84,0,-88,0,-87,-82,-58,0,-64]
];
const ink='#233655',rim='#254985';
const hair=['#99c1ff','#6194d6','#173971'];
const mix=(a,b,t)=>a+(b-a)*t;
export function headStudy({group,put,stack,dot,paint}){
  group('portraits','頭部の方向別原画',()=>{
    const cap=[0,-120,-113,-122,-154,17,-68,78,-55,91,-55,98,-48,111,-48,99,-47,99,-46,94,
      -40,100,-39,111,-38,112,-36,97,-32,93,-28,105,-18,94,17,94,28,105,31,93,36,97,38,112,
      39,102,42,99,46,94,47,99,48,99,48,111,55,98,55,91,68,78,154,17,113,-122,0,-120];
    paint('nape','後ろ髪',cap,hair,rim,1.4);
    for(const [a,L,R,C,X,W,U,V,N,M,E,P,H] of references){
      group('drawing'+a,a+'°の原画',()=>{
        const items=[],side=Math.min(a/90,1),rear=Math.max(0,Math.min(1,(a-102)/37));
        function layer(name,paths,color,stroke=ink,width=0,opacity=100){
          const id='d'+a+'p'+items.length;
          paint(id,name,paths,color,stroke,width,opacity);
          items.push(id);
        }
        const face=a<132?100:0;
        const tip=a>=67?N:L,angle=a>=67?L+4:(L+C)*.5;
        layer('頬・顎・鼻の輪郭',[L,19,L-4,-111,R+8,-112,R,29,R,68,C+26,109,C,112,
          C-6,114,angle+4,94,angle,85,angle-2,82,angle+1,81,angle,78,
          angle-2,65,tip+2,64,tip,57,L,50,L,44,L,19],'#ffdbcf','#975452',1.3,face);
        layer('顎の反射光',[C+4,109,C+21,105,R,71,R,37,R,74,C+14,111,C+4,109],'#fff6d6',ink,0,face*.9);
        layer('頬の色',[dot(X,55,17,5),dot(U,55,8,4)],'#f58f84',ink,0,a<68?19:0);
        layer('耳',[dot(E,46,13,19),dot(-87+16*side,46,10,16)],'#ffc4a8','#a96050',1.1,face);
        layer('耳の内側',[E-6,43,E+3,24,E+17,44,E,52,E+9,39,E+1,39,E-6,43],'#d5816a',ink,0,face);
        layer('鼻筋',[N+1,52,N,53,N-1,56,N,58],null,'#a35f53',1.4,a<67?100:0);
        const m=a>=67?M+5:M,w=14-8*side;
        layer('口',[m-w,78,m-4,81,m+5,81,m+w,78,m+3,83,m-6,82,m-w,78],'#954756','#773841',.85,a<112?100:0);
        // Use equal numbers of controls even where a feature disappears.
        for(const [name,x,r,s] of [['近い目',X,W,1],['遠い目',U,V,-1]]){
          const width=Math.max(.08,r)/21;
          const path=c=>c.map((v,i)=>i%2?v+32:x+s*v*width);
          const opacity=r?100:0;
          const pos=x-3*side,eye=(dx,y,rx,ry)=>dot(pos+dx*width,y,rx*width,ry);
          layer(name+'の白目',path([-22,-6,-14,-18,7,-19,23,-11,18,21,-12,23,-22,-6]),'#fffaff',ink,1,opacity);
          layer(name+'の虹彩',eye(0,31,12,14.7),['#0a102e','#066eb7','#56faff'],ink,.9,opacity);
          layer(name+'の瞳孔',eye(0,30,3.5,8.3),'#0c1635',ink,0,opacity);
          layer(name+'の光',[eye(-5,24,3.6,3.6),eye(5,38,1.7,1.7)],'#ffffff',ink,0,opacity);
          layer(name+'の睫毛と眉',[
            path([-23,-6,-14,-21,7,-22,23,-15,27,-15,28,-17,31,-19,27,-13,25,-12,23,-10,9,-16,-10,-18,-23,-6]),
            path([-20,-22,-9,-29,6,-35,20,-30,6,-32,-9,-26,-20,-22])
          ],'#222039',ink,0,opacity);
        }
        const far=-76-15*side,near=H-5,root=P*.82;
        const bang=[0,-120,-66,-121,-121,-52,-103,11,-97,51,far+9,54,far+11,56,far-4,37,far-5,-3,far,-17];
        const locks=[];
        for(const [q,y] of [[.1,17],[.23,12],[.4,16],[.57,27],[.73,12],[.85,20],[.95,10]]){
          const x=mix(far,near,q);
          bang.push(x-13,-15,x-8,y-6,x,y,x+5,y-7,x+5,-8,x+4,-22);
          locks.push([root,-112,x-23,-68,x-16,-16,x,y-1,x-27,-19,x-31,-63,root,-112]);
        }
        bang.push(near+15,15,near+3,55,near-9,69,near+5,60,near+17,48,near+17,27,
          near+25,38,near+24,51,near+18,58,near+34,42,near+31,28,near+32,13,
          near+30,37,near+40,73,58,82,143,11,118,-119,0,-120);
        layer('前髪と横髪',bang,['#689ada','#a9d2ff','#345d9b'],rim,1.05,a<132?100:0);
        layer('前髪の陰影',locks,'#264977',ink,0,a<132?24:0);
        const streaks=[],fine=[];
        for(let j=0;j<14;j++){
          const u=mix((.76-.27*side)*(1-rear),1,(j+.5)/14),x=u*137-68,y=85+10*Math.sin(j*1.9);
          const m=240*u-120;
          streaks.push([root,-113,m,-86,m+13,24,x,y,m+4,23,m-9,-75,root,-113]);
          fine.push([root,-112,m-4,-77,m+11,29,x,y]);
        }
        layer('毛束の反射',streaks,'#d6f4ff',ink,0,25);
        layer('毛流れ',fine,null,'#234980',.78,48);
        const highlights=Array.from({length:22},(_,j)=>{
          const x=-81+j*7.4,y=-58+x*x*.002+3*Math.cos(j),l=7+9*Math.sin(6*j)**2;
          const u=(x-root)*.13;
          return [x-u,y-10,x-2,y-3,x+1,y+5,x+u,l+y,x+5,y+4,x+4,y-6,x-u,y-10];
        });
        layer('ハイライト',highlights,'#e4ffff',ink,0,68);
        layer('頭頂の浮き毛',[-1,1].map(s=>{
          const h=P*.55,d=s*(1-.29*side);
          return [h,-109,h+d*7,-157,h+d*62,-148,h+d*80,-106,h+d*61,-143,h+d*16,-143,h,-105];
        }),hair,rim,.92);
        stack('sheet'+a,'方向 '+a+'°',...items);
      });
    }
    put('viewPair','faces1','正面と斜め',{second:38},{a:'sheet0',b:'sheet38'});
    references.slice(2).forEach(([angle],i)=>put('viewAdd','faces'+(i+2),'原画 '+angle+'°',{angle},{keys:'faces'+(i+1),geometry:'sheet'+angle}));
    put('viewSample','features','顔と髪の制御点を補間',{},{keys:'faces5',view:'headView'});
    put('viewSwitch','profile','後頭部では輪郭を切り替える',{from:0,to:116},
      {a:'features',b:'sheet132',view:'headView'});
    put('viewData','tilt','頭から見た仰角',{key:'pitch'},{view:'headView'});
    put('mapRange','lift','俯瞰とあおりの補正',{from:-50,to:50,a:-16,b:16},{value:'tilt'});
    put('layerPose','shift','顔の上下',{},{geometry:'profile',dy:'lift'});
    stack('portraitArt','頭の合成','nape','shift');
    put('mapRange','hairFront','低い視点で襟の重なりを補正',{from:-60,to:0,a:190,b:52},{value:'tilt'});
    put('pinView','headInk','頭を配置',{mirror:'negative'},{geometry:'portraitArt',view:'headView',bias:'hairFront'});
  });
}
