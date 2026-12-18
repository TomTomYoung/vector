import {drawingExamples} from './drawingExamples.js';
import {portraits} from './portrait/index.js';
import {gallery,buildGallery} from './gallery.js';
// IDs and links use the original v1 graph format. Coordinates refer to the
// node board. Only source values depend on the user's drawing size.
export const extraExamples={
  seeds:'ひまわりの種', glass:'ステンドグラス', wave:'波の帯', wheels:'歯車の輪郭',
  threads:'糸かけの星', tunnel:'四角のトンネル', daisies:'花のタイル', gauges:'長さで変わる目盛り',
  ...gallery,...drawingExamples,...portraits
};
export function buildExample(name,add,x,y,r){
  const center={x,y};
  const out=(id,left=810,top=108)=>add('output','end',left,top,{},{geometry:id});
  switch(name){
    case 'seeds':
      add('ellipse','seed',0,0,{...center,rx:r*.052,ry:r*.035,steps:18});
      add('sunflower','field',0,248,{...center,radius:r,count:180});
      add('instance','plant',265,117,{angle:20},{geometry:'seed',points:'field'});
      add('scaleSeries','grow',525,130,{first:.35,last:1.2},{geometry:'plant'});
      add('gradient','color',785,115,{start:'#51233d',end:'#e88920',opacity:94},{geometry:'grow'});
      out('color',1045,160);break;
    case 'glass':
      add('randomRect','sites',0,0,{...center,w:r*2.5,h:r*1.8,count:50});
      add('voronoi','cells',270,26,{...center,w:r*2.5,h:r*1.8},{points:'sites'});
      add('scaleSeries','gaps',540,65,{first:.92,last:.92},{geometry:'cells'});
      add('gradient','glaze',810,50,{start:'#142d76',end:'#31c7b0',opacity:90},{geometry:'gaps'});
      out('glaze',1080,86);break;
    case 'wave':
      add('sine','wave',0,0,{...center,w:2.5*r,amp:.29*r,cycles:1.6});
      add('array','bands',270,32,{count:22,dx:0,dy:r*.036,angle:1.2},{geometry:'wave'});
      add('gradient','hues',540,48,{start:'#2747c2',end:'#d9295e'},{geometry:'bands'});
      out('hues');break;
    case 'wheels':
      add('gear','outer',0,0,{...center,radius:r,teeth:12,depth:r*.2});
      add('polygon','bore',0,235,{...center,radius:r*.32,count:8});
      add('booleanOutline','cut',270,150,{operation:'difference'},{a:'outer',b:'bore'});
      out('cut',540,180);break;
    case 'threads':
      add('circlePoints','ring',0,0,{...center,radius:r,count:79});
      add('chords','strings',270,53,{step:32},{points:'ring'});
      add('gradient','thread',540,22,{start:'#173c90',end:'#ee6a2d'},{geometry:'strings'});
      out('thread',810,55);break;
    case 'tunnel':
      add('rectangle','frame',0,0,{...center,w:2*r,h:2*r});
      add('nested','repeat',270,0,{count:28,step:.91,angle:6},{geometry:'frame'});
      add('gradient','depth',540,0,{start:'#10746e',end:'#d4345b',opacity:0},{geometry:'repeat'});
      out('depth',810,40);break;
    case 'daisies':
      add('flower','blossom',0,0,{...center,radius:r*.107,amp:r*.032,frequency:6,steps:72});
      add('hexPoints','places',0,300,{...center,cols:8,rows:7,spacing:r*.31});
      add('instance','tile',266,155,{},{geometry:'blossom',points:'places'});
      add('alternate','inks',532,155,{a:'#274865',b:'#db7640'},{geometry:'tile'});
      out('inks',800,190);break;
    case 'gauges':
      add('line','guide',0,0,{x1:x-r,y1:y,x2:x+r,y2:y});
      add('pathLength','measure',245,250,{},{geometry:'guide'});
      add('math','divide',490,235,{op:'div',b:20},{a:'measure'});
      add('round','whole',735,235,{},{value:'divide'});
      add('clamp','limits',980,225,{low:2,high:256},{value:'whole'});
      add('sample','ticks',1225,25,{},{geometry:'guide',count:'limits'});
      add('line','mark',1225,205,{x1:x,y1:y-r*.12,x2:x,y2:y+r*.12});
      add('instance','repeat',1470,118,{},{geometry:'mark',points:'ticks'});
      add('join','join',1715,4,{},{a:'guide',b:'repeat'});
      out('join',1960,4);break;
    default:return buildGallery(name,add,x,y,r);
  }
}
