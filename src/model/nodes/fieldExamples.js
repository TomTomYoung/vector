// Each recipe is just values, links and groups. There is no preset-specific
// evaluator or renderer. Distances use the same units as the input drawing.
export const fieldExamples={
  crossWeave:'交互にくぐる2本の線',curveLight:'毛束を横切る光の帯',flowRibbon:'接線とリボンの配色',
  tideMap:'符号付き距離と等高線',lineEclipse:'円の奥に隠れる波線'
};
export function fieldExample(name,add,cx,cy,w,h,draw){
  const s=name==='curveLight' ? .9*Math.min(w/290,h/460):Math.min(w/680,h/460);
  const xy=coords=>coords.map((v,i)=>+(v*s+(i%2?cy:cx)).toFixed(5));
  const groups=[];
  const group=(id,title,x,y,...members)=>groups.push({id,title,x,y,members});
  const put=(type,id,x,y,values={},inputs={},title)=>{
    const n=add(type,id,x,y,values,inputs);
    if(title)n.title=title;
    return n;
  };
  function pen(id,x,y,coords,title,closed=false){
    const n=put('penPaths',id,x,y,{form:closed?'closed':'open',steps:32,width:1.2*s},{},title);
    n.strokes=[xy(coords)];
  }
  function cubic(id,x,y,coords,title){
    const [x1,y1,x2,y2,x3,y3,x4,y4]=xy(coords);
    put('cubic',id,x,y,{x1,y1,x2,y2,x3,y3,x4,y4,steps:42},{},title);
  }
  function end(geometry,x,y){
    put('output','end',x,y,{},{geometry});
    return groups.length?groups:undefined;
  }
  if(name==='crossWeave'){
    const path=[-297,90,-231,90,-165,-90,-99,-90,-33,-90,33,90,99,90,165,90,231,-90,297,-90];
    for(const [id,y,which,dark,pale] of [['a',0,'odd','#153776','#36bced'],['b',370,'even','#a02955','#ff9861']]){
      const b=id==='a'?'b':'a';
      pen(id,0,y,path.map((n,i)=>id==='a'||i%2===0?n:-n),id==='a'?'青い線の形':'赤い線の形');
      put('cutCrossings',id+'Cut',275,y+85,{gap:56*s,which},{a:id,b});
      put('paint',id+'Rim',0,0,{width:36*s,stroke:dark},{geometry:id+'Cut'},'縁');
      put('paint',id+'Core',0,255,{width:30*s,stroke:pale},{geometry:id+'Cut'},'内側');
      put('join',id+'Ink',275,135,{},{a:id+'Rim',b:id+'Core'});
      group(id+'Pair',id==='a'?'青い線の縁と色':'赤い線の縁と色',555,y+103,id+'Rim',id+'Core',id+'Ink');
    }
    put('join','both',830,245,{},{a:'aInk',b:'bInk'});
    return end('both',1100,270);
  }
  if(name==='curveLight'){
    const ids=[];
    draw('silkStudy',(type,id,...args)=>{
      if(type==='output')return {y:0};
      ids.push(id);return add(type,id,...args);
    },cx,cy,w,h);
    group('locks','毛束の形と地色',0,0,...ids);
    pen('guide',0,225,[-158,-32,-100,-164,69,-162,141,-29],'光の基準線');
    put('palette2','sides',0,0,{a:'#fff9c4',alphaA:96,b:'#073b9c',alphaB:0});
    put('insertStop','flash',270,0,{ink:'#96ffff',at:21,alpha:80},{palette:'sides'});
    put('insertStop','glint',540,0,{ink:'#288edd',at:64,alpha:20},{palette:'flash'});
    group('tone','中心から外への配色',0,620,'sides','flash','glint');
    put('curveShade','ribbon',280,255,{from:0,to:38*s,resolution:122,levels:45},
      {geometry:'lightBase',guide:'guide',palette:'glint'});
    put('blendLayers','mix',560,100,{mode:'screen',amount:89},{a:'lightOut',b:'ribbon'});
    return end('mix',840,110);
  }
  if(name==='flowRibbon'){
    cubic('left',0,0,[-300,110,-222,-190,-78,-132,0,-35],'前半の曲線');
    cubic('right',0,400,[22,46,121,108,192,172,298,-111],'後半の曲線');
    put('smoothJoin','spine',270,140,{strength:112,steps:52},{a:'left',b:'right'});
    put('strokeProfile','ribbon',550,0,{start:9*s,middle:112*s,end:6*s,peak:44},{geometry:'spine'});
    put('palette3','spectrum',550,450,{start:'#11256e',middle:'#5237ac',end:'#d73450',at:49});
    put('insertStop','turquoise',820,460,{ink:'#04b8c6',at:25},{palette:'spectrum'});
    put('insertStop','peach',1090,455,{ink:'#ff9050',at:81},{palette:'turquoise'});
    put('alongShade','paint',290,5,{levels:80,resolution:104},{geometry:'ribbon',guide:'spine',palette:'peach'});
    put('palette2','rim',0,0,{a:'#d3faff',b:'#95b5ff',alphaA:90,alphaB:0});
    put('edgeShade','edges',270,0,{to:26*s,resolution:105,levels:24},{geometry:'ribbon',palette:'rim'});
    group('shape','曲線と太さ',0,0,'left','right','spine','ribbon');
    group('stops','長さ方向の5色',0,240,'spectrum','turquoise','peach');
    group('lighting','輪郭からの光',280,375,'rim','edges');
    put('blendLayers','mix',620,145,{mode:'screen',amount:72},{a:'paint',b:'edges'});
    return end('mix',900,150);
  }
  if(name==='tideMap'){
    pen('shore',0,0,[-158,33,-182,-64,-114,-138,-30,-97,65,-54,55,-137,144,-51,219,27,90,60,56,98,
      -14,174,-32,65,-96,83,-149,101,-155,68,-158,33],'海岸線',true);
    put('fieldGrid','samples',270,30,{resolution:96,pad:94*s},{geometry:'shore'});
    put('signedDistance','depth',545,90,{},{points:'samples',guide:'shore'});
    put('palette3','elevation',0,410,{start:'#276a64',middle:'#fff2bd',end:'#123969',at:40});
    put('insertStop','shoreline',270,425,{ink:'#74dbd6',at:44},{palette:'elevation'});
    put('insertStop','coast',545,425,{ink:'#2481b4',at:70},{palette:'shoreline'});
    const data={points:'samples',series:'depth'};
    put('fieldFill','sea',820,345,{from:-84*s,to:126*s,levels:41},{...data,palette:'coast'});
    put('fieldIsolines','waves',820,0,{start:-75*s,interval:15*s,count:14,ink:'#1d4265',width:1.2*s},data);
    put('blendLayers','map',1090,220,{mode:'multiply',amount:58},{a:'sea',b:'waves'});
    group('seaScale','標高と水深の配色',290,390,'elevation','shoreline','coast');
    return end('map',1360,265);
  }
  cubic('wave',0,0,[-286,-48,-76,-265,79,60,286,-117],'波の形');
  put('array','waves',275,0,{count:14,dx:0,dy:16*s,angle:0},{geometry:'wave'});
  put('ellipse','sun',0,415,{x:cx+30*s,y:cy-24*s,rx:144*s,ry:144*s,steps:100},{},'円の位置');
  put('occludeLine','behind',560,0,{margin:9*s},{a:'waves',b:'sun'});
  put('paint','ink',845,0,{width:4.6*s,stroke:'#12356e'},{geometry:'behind'});
  put('palette3','dawn',280,405,{start:'#ba215a',middle:'#ff7c4a',end:'#fff097',at:46});
  put('edgeShade','disc',560,357,{to:144*s,resolution:92,levels:52},{geometry:'sun',palette:'dawn'});
  put('join','art',1110,180,{},{a:'ink',b:'disc'});
  return end('art',1380,200);
}
