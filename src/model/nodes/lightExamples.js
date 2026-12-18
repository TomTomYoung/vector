// These recipes build ordinary editable graphs, including the two fitted
// surfaces in the portrait. The examples share no rendering code.
export const lightExamples={
  litPortrait:'顔と前髪の共通光源',litStudio:'立体と落ち影',litCells:'点光源でセル塗り',inkSamples:'左右の筆圧と色'
};
export function lightExample(name,add,cx,cy,w,h,draw){
  const s=Math.min(w/800,h/520,8);
  const X=x=>cx+x*s,Y=y=>cy+y*s;
  const groups=[];
  const group=(id,title,x,y,...members)=>groups.push({id,title,x,y,members});
  function palette(id,x,y,title,start,middle,end,at=50){
    add('palette3',id,x,y,{start,middle,end,at}).title=title;
  }
  const end=(x,y,geometry)=>add('output','end',x,y,{},{geometry});
  if(name==='inkSamples'){
    const pen=add('penPaths','spline',0,0,{steps:42});
    pen.strokes=[[-334,148,-310,-75,-32,-212,77,-109,200,8,-150,266,-126,77,-111,-40,139,-161,338,82]
      .map((v,i)=>i%2?Y(v):X(v))];
    const samples=(key,title,y,values)=>{
      const n=add(key==='colors'?'colorList':'numberList',key,278,y);
      n.title=title;n.samples=values;
    };
    samples('left','左の幅',-300,[0,3,31,60,30,12,6,4,1,0].map(v=>s*v));
    samples('right','右の幅',-65,[0,11,8,3,8,14,26,54,44,0].map(v=>s*v));
    samples('colors','線の色',170,['#12366a','#04a5b4','#b1eee5','#374684','#d65569','#ffb036']);
    samples('alpha','濃度',330,[.3,1,1,.74,.9,1,1,.55]);
    add('sideTintStroke','ink',550,0,{},{geometry:'spline',left:'left',right:'right',colors:'colors',alpha:'alpha'});
    end(824,0,'ink');
  }else if(name==='litCells'){
    add('pointLight','spot',0,0,{x:X(-250),y:Y(-228),z:630*s,range:590*s,energy:190});
    add('ellipsoidSurface','form',0,345,{x:X(-32),y:Y(-24),z:136*s,rx:214*s,ry:155*s,rz:132*s,angle:-28});
    add('surfaceOutline','border',272,250,{},{surface:'form'});
    palette('warm',272,-118,'セル塗りの色','#401d51','#d1465d','#ffca75',52);
    palette('shine',272,450,'光沢の色','#000000','#ffad6a','#fffce0');
    const wires={geometry:'border',surface:'form',light:'spot'};
    add('shadeSurface','cells',548,-110,{mode:'cell',steps:4,shine:0,ambient:6,resolution:112},{...wires,palette:'warm'});
    add('shadeSurface','glint',548,432,{mode:'specular',gloss:62,levels:5,resolution:112},{...wires,palette:'shine'});
    add('blendLayers','paint',822,0,{mode:'screen',amount:94},{a:'cells',b:'glint'});
    add('castShadow','shadow',822,280,{ink:'#542354',opacity:26},{surface:'form',light:'spot'});
    add('join','scene',1094,128,{},{a:'shadow',b:'paint'});
    end(1366,128,'scene');
  }else if(name==='litStudio'){
    add('sunLight','sun',0,62,{azimuth:-140,elevation:50});
    function solid(id,title,y,type,values,colors){
      const form=id+'Form',tone=id+'Tone',geometry=id+'Outline',ink=id+'Paint',shade=id+'Shadow';
      add(type,form,0,0,values);
      palette(tone,0,420,'配色',...colors);
      add('surfaceOutline',geometry,270,0,{},{surface:form});
      add('shadeSurface',ink,540,0,{shine:65,gloss:28,resolution:88,levels:42},
        {surface:form,light:'sun',geometry,palette:tone});
      add('castShadow',shade,270,230,{opacity:24},{surface:form,light:'sun'});
      group(id,title,270,y,form,tone,geometry,ink,shade);
    }
    solid('pillar','円柱',-150,'cylinderSurface',{x:X(-254),y:Y(-21),rx:s*65,ry:s*130,rz:s*64,z:s*65,angle:13},
      ['#18275f','#2764bf','#c6fcff']);
    solid('peak','円錐',68,'coneSurface',{x:X(-58),y:Y(-38),rx:s*113,ry:s*145,rz:s*85,z:s*86,angle:0},
      ['#0e3755','#039888','#c2ffe6']);
    solid('orb','球',286,'sphereSurface',{x:X(157),y:Y(27),radius:102*s,z:s*103},
      ['#681749','#e44552','#ffcf85']);
    add('join','first',540,-132,{},{a:'pillarShadow',b:'peakShadow'});
    add('compose','scene',812,0,{},{back:'first',lower:'orbShadow',mid:'pillarPaint',upper:'peakPaint',top:'orbPaint'});
    end(1084,0,'scene');
  }else{
    const byId=new Map();
    groups.push(...draw('blueInk',(type,id,...args)=>{
      const n=add(type,id,...args);byId.set(id,n);return n;
    },cx,cy,w,h));
    add('sunLight','sun',0,0,{azimuth:-46,elevation:37}).title='顔と前髪を照らす';
    palette('blush',270,-170,'肌の色','#d48879','#fcc6ab','#fff1dd',44);
    palette('sky',270,136,'髪の反射色','#222f60','#6690d0','#dfffff');
    function light(id,title,geometry,base,tone,options,mode,amount,parent,x,y){
      const form=id+'Form',paint=id+'Paint',combine=id+'Lit';
      add('fitSurface',form,0,0,{depth:80},{geometry});
      add('shadeSurface',paint,270,0,options,{geometry,surface:form,light:'sun',palette:tone});
      add('blendLayers',combine,548,0,{mode,amount},{a:base,b:paint});
      group(id,title,x,y,form,paint,combine);
      groups.find(g=>g.id===parent).members.push(id);
      return combine;
    }
    byId.get('features').inputs.back=light('faceLamp','肌の照明','outline','skin','blush',
      {mode:'cell',steps:5,shine:6,ambient:16,resolution:84},'normal',76,'skinGroup',552,0);
    byId.get('picture').inputs.upper=light('hairLamp','髪の照明','lightBase','lightOut','sky',
      {resolution:80,levels:28,gloss:16,shine:72},'overlay',55,'hairGroup',552,0);
    group('subject','人物',550,0,'faceGroup','hairGroup','backGroup','picture');
    Object.assign(byId.get('end'),{x:824,y:0});
  }
  return groups;
}
