export const gallery={
  pulse:'音の花', bubbles:'濃淡のドット', signal:'波形の棒グラフ', tapes:'リボンの束', weights:'重みで変わる曲線',
  lace:'光の糸', prism:'万華鏡', butterfly:'蝶の軌跡', crystal:'三角形の結晶', fern:'シダの葉',
  tree:'枝分かれの木', labyrinth:'一筆の迷路', net:'点をつなぐ樹形図'
};
export function buildGallery(name,add,x,y,r){
  const center={x,y};
  const out=(id,left=810,top=108)=>add('output','end',left,top,{},{geometry:id});
  switch(name){
    case 'pulse':
      add('waveSeries','wave',0,84,{count:288,cycles:9,amp:.42,base:.58,phase:90});
      add('radialBars','bars',265,0,{...center,base:r*.35,gain:r*.68},{series:'wave'});
      add('colorBy','tint',530,0,{start:'#113373',end:'#ed522b'},{geometry:'bars',series:'wave'});
      out('tint',795,54);break;
    case 'bubbles':
      add('hexPoints','field',0,94,{...center,rows:17,cols:22,spacing:r*.11});
      add('noiseField','noise',265,225,{scale:r*.34,seed:7},{points:'field'});
      add('bubbles','dots',530,0,{scale:r*.055,steps:24},{points:'field',series:'noise'});
      add('colorBy','ink',795,40,{start:'#2c1e73',end:'#00a995'},{geometry:'dots',series:'noise'});
      out('ink',1060,65);break;
    case 'signal':
      add('noiseSeries','signal',0,30,{count:95,scale:14,seed:31});
      add('barChart','bars',270,0,{x,y:y+r*.65,w:r*2.6,h:r*1.3},{series:'signal'});
      add('gradient','tint',540,0,{start:'#4057c7',end:'#d43969',opacity:95},{geometry:'bars'});
      out('tint',810,38);break;
    case 'tapes':
      add('sine','guide',0,0,{...center,w:r*2.25,amp:r*.25,cycles:1.5,steps:156});
      add('sample','path',265,45,{count:110},{geometry:'guide'});
      add('bellSeries','widths',265,205,{count:110,width:27});
      add('ribbon','strip',530,107,{scale:r*.13},{points:'path',series:'widths'});
      add('array','repeat',795,85,{count:9,dx:0,dy:0,angle:8},{geometry:'strip'});
      add('gradient','ink',1060,90,{start:'#1b55ae',end:'#e63b71',opacity:43},{geometry:'repeat'});
      out('ink',1325,130);break;
    case 'weights':
      add('linePoints','row',0,0,{x1:x-r*1.25,x2:x+r*1.25,y1:y,y2:y,count:9});
      add('wavePoints','controls',265,0,{amp:r*.76,period:4},{points:'row'});
      add('sequence4','weights',270,244,{a:1,b:5,c:1,d:.45});
      add('nurbs','curve',530,170,{degree:3,steps:240},{points:'controls',weights:'weights'});
      add('paint','ink',795,190,{stroke:'#146597',width:4},{geometry:'curve'});
      add('ellipse','marker',530,-96,{...center,rx:r*.029,ry:r*.029,steps:18});
      add('instance','handles',795,-76,{},{geometry:'marker',points:'controls'});
      add('join','both',1060,59,{},{a:'ink',b:'handles'});
      out('both',1325,65);break;
    case 'lace':
      add('ellipsePoints','outer',0,0,{...center,w:2.5*r,h:1.66*r,count:121});
      add('circlePoints','inner',0,260,{...center,radius:.6*r,count:121,angle:86});
      add('bridges','strings',265,132,{},{points:'outer',target:'inner'});
      add('gradient','tint',530,90,{start:'#282471',end:'#ee7830'},{geometry:'strings'});
      out('tint',795,132);break;
    case 'prism':
      add('superellipse','glass',0,0,{x:x+r*.55,y:y-r*.18,w:r*.92,h:r*.38,power:3,steps:80});
      add('kaleidoscope','repeat',265,18,{...center,count:12},{geometry:'glass'});
      add('gradient','tint',530,24,{start:'#008984',end:'#4e38a8',opacity:14},{geometry:'repeat'});
      out('tint',795,66);break;
    case 'butterfly':
      add('butterfly','guide',0,0,{...center,scale:r*.25,steps:1000});
      add('edges','strands',265,42,{},{geometry:'guide'});
      add('gradient','tint',530,26,{start:'#5b2492',end:'#d93b52'},{geometry:'strands'});
      out('tint',795,60);break;
    case 'crystal':
      add('gasket','crystal',0,0,{x,y:y+.22*r,radius:r*1.14,depth:5});
      add('gradient','ice',270,26,{start:'#005878',end:'#53c4c0',opacity:78},{geometry:'crystal'});
      out('ice',540,48);break;
    case 'fern':
      add('fern','leaf',0,0,{...center,h:2.1*r,count:960});
      add('sequence4','radii',0,220,{a:1,b:.65,c:.95,d:.72});
      add('bubbles','dots',265,106,{scale:.015*r,steps:12},{points:'leaf',series:'radii'});
      add('gradient','tint',530,112,{start:'#115151',end:'#60a939',opacity:85},{geometry:'dots'});
      out('tint',795,146);break;
    case 'tree':
      add('tree','branch',0,0,{x,y:y+.88*r,length:.58*r,depth:8,spread:25});
      add('shapeData','lengths',265,194,{mode:'length'},{geometry:'branch'});
      add('normalizeSeries','range',530,194,{low:0,high:1},{series:'lengths'});
      add('colorBy','wood',795,8,{start:'#039379',end:'#512444'},{geometry:'branch',series:'range'});
      out('wood',1060,46);break;
    case 'labyrinth':
      add('hilbert','walk',0,0,{...center,w:r*1.95,order:4});
      add('edges','parts',265,18,{},{geometry:'walk'});
      add('gradient','inks',530,0,{start:'#353a88',end:'#d6355b'},{geometry:'parts'});
      out('inks',795,36);break;
    case 'net':
      add('halton','sites',0,0,{...center,w:2.35*r,h:1.7*r,count:160});
      add('shortestTree','tree',265,60,{},{points:'sites'});
      add('gradient','tint',530,30,{start:'#062e61',end:'#05a086'},{geometry:'tree'});
      out('tint',795,70);break;
    default:throw Error('未対応の作例です。');
  }
}
