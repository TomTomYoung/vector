import {line as l,curve,box,circle as c,arc,dot,plus,cross,leads,pair,arrow,series,tag,wedge,solid} from './pen.js';

export function electrical(group){
  const passive=group('抵抗・容量・コイル');
  const r=(id,name,...draw)=>passive(id,name,pair(),...draw);
  const rect=[leads(-16),box(-16,-6,16,6)];
  const zig=l(-32,0,-18,0,-15,-7,-9,7,-3,-7,3,7,9,-7,15,7,18,0,32,0);
  r('resistor','抵抗器・角形 R',rect);
  r('resistor-zig','抵抗器・ジグザグ R',zig);
  r('rheostat','可変抵抗器',rect,arrow(-14,16,14,-16));
  r('preset-r','半固定抵抗器',rect,l(-14,16,14,-16),l(10,-20,18,-12));
  passive('potentiometer','ポテンショメータ',{...pair('A','B'),W:[0,-32]},zig,arrow(0,-32,0,-7));
  r('thermistor-ntc','サーミスタ NTC',rect,l(-21,15,-12,15,13,-15),tag('T',-8,-15,.62),l(-18,-15,-14,-15));
  r('thermistor-ptc','サーミスタ PTC',rect,l(-21,15,-12,15,13,-15),tag('T',-8,-15,.62),plus(-17,-15,2.6));
  r('varistor','バリスタ MOV',rect,l(-21,15,-12,15,13,-15),tag('U',-10,-15,.7));
  const rays=[arrow(-4,-26,6,-14,4),arrow(7,-26,17,-14,4)];
  r('photoresistor','光依存抵抗 CdS LDR',zig,rays);
  const cap=[leads(-4),l(-4,-15,-4,15),l(4,-15,4,15)];
  r('capacitor','コンデンサ C',cap);
  passive('cap-polar','有極性コンデンサ',pair('+','−'),cap,plus(-13,-11));
  passive('cap-electro','電解コンデンサ',pair('+','−'),leads(-4),l(-4,-15,-4,15),curve(9,-15,2.33,-8,2.33,8,9,15),plus(-13,-11));
  r('cap-variable','可変コンデンサ バリコン',cap,arrow(-18,17,18,-17));
  r('cap-trimmer','トリマコンデンサ',cap,l(-18,17,18,-17),l(14,-21,22,-13));
  r('crystal','水晶振動子 XTAL',leads(-10),l(-10,-13,-10,13),l(10,-13,10,13),box(-5,-16,5,16));
  const coil=[leads(-20),series(4,i=>arc(i*10-15,0,5,180,360,9))];
  r('inductor','インダクタ・空芯 L',coil);
  r('coil-core','鉄芯コイル',coil,l(-19,-14,19,-14),l(-19,-18,19,-18));
  r('coil-ferrite','フェライトコイル',coil,series(4,i=>l(10*i-19,-14,10*i-12,-14)));
  r('coil-tuned','可変コイル',coil,arrow(-16,11,16,-20));
  const transformer=[l(-32,-20,-11,-20),l(-32,20,-11,20),l(11,-20,32,-20),l(11,20,32,20),
    series(4,i=>[arc(-11,10*i-15,5,-90,90),arc(11,10*i-15,5,-90,-270)])];
  const windings={P1:[-32,-20],P2:[-32,20],S1:[32,-20],S2:[32,20]};
  const core=[l(-2,-22,-2,22),l(2,-22,2,22)];
  passive('transformer','変圧器 トランス',windings,transformer,core);
  passive('transformer-air','空芯変成器',windings,transformer);
  passive('transformer-tap','中点タップ付き変圧器',{...windings,CT:[32,0]},transformer,core,l(11,0,32,0));
  passive('choke','コモンモードチョーク',windings,transformer,core,dot(-17,-14),dot(17,-14));

  const power=group('電源・接地・配線');
  const dc=pair('+','−'), up={端子:[0,-32]};
  const cell=[l(-4,-17,-4,17),solid(box(3,-8,5,8))];
  power('cell','電池・単セル',dc,leads(-4),cell,plus(-13,-13));
  power('battery','組電池 バッテリー',dc,leads(-12,12),l(-12,-17,-12,17),solid(box(-5,-8,-3,8)),l(4,-17,4,17),solid(box(11,-8,13,8)),plus(-21,-13));
  const source=[leads(-17),c(0,0,17)];
  power('voltage','直流電圧源 DC',dc,source,plus(-8,0),l(4,0,12,0));
  const sine=curve(-11,0,-8,-13,-4,-13,0,0,4,13,8,13,11,0);
  power('ac','交流電圧源 AC',pair(),source,sine);
  power('pulse','パルス電源',pair(),source,l(-11,6,-6,6,-6,-6,5,-6,5,6,11,6));
  power('triangle-source','三角波発生器',pair(),source,l(-11,7,-5,-7,5,7,11,-7));
  power('current','定電流源',pair('IN','OUT'),source,arrow(-10,0,10,0,7));
  const diamond=[leads(-19),l(-19,0,0,-19,19,0,0,19,-19,0)];
  power('controlled-v','従属電圧源',dc,diamond,plus(-7,0,3),l(4,0,10,0));
  power('controlled-i','従属電流源',pair(),diamond,arrow(-10,0,10,0));
  power('earth','接地 アース GND',up,l(0,-32,0,0),l(-18,0,18,0),l(-12,7,12,7),l(-6,14,6,14));
  power('signal-ground','信号グランド GND',up,l(0,-32,0,0),l(-16,0,16,0,0,18,-16,0));
  power('chassis','筐体接地 シャーシ',up,l(0,-32,0,0),l(-15,0,15,0),series(3,i=>l(i*15-15,0,i*15-22,12)));
  power('protective-earth','保護接地 PE',up,l(0,-32,0,0),c(0,0,21),l(-15,0,15,0),l(-10,6,10,6),l(-5,12,5,12));
  power('vcc','正電源 VCC',{VCC:[0,32]},l(0,32,0,-5),l(-12,-5,12,-5),tag('VCC',0,-16,.8));
  power('vdd','正電源 VDD',{VDD:[0,32]},l(0,32,0,2),l(-7,2,0,-7,7,2,-7,2),tag('VDD',0,-18,.8));
  power('terminal','接続端子',{端子:[-32,0]},l(-32,0,-7,0),c(0,0,7));
  power('test-point','テストポイント TP',up,l(0,-32,0,-6),c(0,0,6),tag('TP',0,17,.75));
  const four={...pair('左','右'),上:[0,-32],下:[0,32]};
  power('junction','配線の接続点',four,plus(0,0,32),dot(0,0,4));
  power('jump','交差・非接続',four,l(0,-32,0,32),leads(-8),arc(0,0,8,180,360));
  power('tee','配線の分岐',{...pair(),下:[0,32]},l(-32,0,32,0),l(0,0,0,32),dot(0,0,3));
  power('no-connect','未接続 NC',{端子:[-32,0]},l(-32,0,0,0),cross(0,0,8));
  power('net-port','信号ポート',{端子:[32,0]},l(-24,-10,14,-10,24,0,14,10,-24,10,-24,-10),l(24,0,32,0));
  power('bus-tap','バス引き出し',{...pair(),分岐:[18,-32]},solid(box(-32,-1.5,32,1.5)),l(0,0,18,-18,18,-32));
  power('coax','同軸ケーブル',{...pair(),外導体:[0,32]},l(-32,0,32,0),c(0,0,8,14),l(0,14,0,32));
  power('antenna','アンテナ',{給電:[0,32]},l(0,32,0,-21),l(-17,-21,0,6,17,-21,-17,-21));

  const semi=group('半導体・光素子');
  const diode=[leads(-10),l(-10,-12,10,0,-10,12,-10,-12)];
  const bar=l(10,-12,10,12), ak=pair('A','K');
  semi('diode','ダイオード D',ak,diode,bar);
  semi('diode-solid','ダイオード・黒',ak,leads(-10),wedge(-10,-12,10,0,-10,12),bar);
  semi('zener','ツェナーダイオード 定電圧',ak,diode,l(4,-16,10,-12,10,12,16,16));
  semi('schottky','ショットキーバリアダイオード',ak,diode,l(4,-8,4,-12,10,-12,10,12,16,12,16,8));
  semi('varicap','可変容量ダイオード バリキャップ',ak,l(-32,0,-10,0),l(-10,-12,10,0,-10,12,-10,-12),bar,l(16,-12,16,12),l(16,0,32,0));
  semi('led','発光ダイオード LED',ak,diode,bar,arrow(-7,-15,3,-25,4),arrow(3,-12,13,-22,4));
  semi('photodiode','フォトダイオード 受光',ak,diode,bar,rays);
  semi('scr','サイリスタ SCR',{...ak,G:[-7,32]},diode,bar,l(7,2,7,14,-7,24,-7,32));
  semi('diac','双方向トリガーダイオード DIAC',pair(),leads(-10),l(-10,-14,-10,14,10,7,-10,0),l(10,14,10,-14,-10,-7,10,0));
  semi('bridge','ブリッジ整流器',{AC1:[-32,0],AC2:[32,0],'+':[0,-32],'−':[0,32]},leads(-24),l(0,-32,0,-24,24,0,0,24,-24,0,0,-24),l(0,24,0,32),plus(0,-11,3),l(-3,11,3,11),curve(-8,0,-6,-6,-3,-6,0,0,3,6,6,6,8,0));
  for(const p of [false,true]){
    const name=p?'P':'N',id=p?'p':'n';
    const pins={B:[-32,0],C:[12,-32],E:[12,32]};
    const bjt=[c(0,0,23),solid(box(-7,-13,-5,13)),l(-6,-6,12,-17,12,-32),l(-6,6,12,17,12,32),
      p?arrow(10,15.8,-3,7.8,7):arrow(-3,7.8,10,15.8,7)];
    semi(p?'pnp':'npn',(p?'PNP':'NPN')+' トランジスタ BJT',pins,bjt,l(-32,0,-6,0));
    semi('photo-'+id,'フォトトランジスタ '+(p?'PNP':'NPN'),{C:pins.C,E:pins.E},bjt,arrow(-30,-10,-15,-2),arrow(-30,-20,-15,-12));
    const fet={G:[-32,0],D:[13,-32],S:[13,32]};
    const ds=[l(13,-32,13,-13,0,-13),l(13,32,13,13,0,13)];
    semi('jfet-'+id,name+'チャネル JFET',fet,ds,l(0,-18,0,18),l(-32,0,0,0),p?arrow(0,0,-11,0,7):arrow(-12,0,0,0,7));
    for(const enh of [true,false]){
      semi('mos-'+id+(enh?'':'-depletion'),name+'MOSFET・'+(enh?'エンハンスメント':'デプレッション'),fet,ds,
        l(-32,0,-7,0),l(-7,-17,-7,17),enh?series(3,i=>l(0,13*i-17,0,13*i-9)):l(0,-17,0,17),
        l(0,0,13,0,13,13),p?arrow(0,0,12,0,7):arrow(13,0,1,0,7));
    }
  }
}
