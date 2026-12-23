import {line as l,curve,box,circle as c,arc,dot,plus,cross,leads,pair,arrow,series,tag} from './pen.js';

export function control(group){
  const sw=group('開閉・継電・保護');
  const contacts=[leads(-15),c(-12,0,3),c(12,0,3)];
  const a=l(-10,-2,11,-14),b=l(-9,0,9,0);
  sw('spst','スイッチ・開 SPST',pair(),contacts,a);
  sw('spst-on','スイッチ・閉 SPST',pair(),contacts,b);
  sw('spdt','切替スイッチ SPDT',{COM:[-32,0],A:[32,-12],B:[32,12]},
    l(-32,0,-15,0),c(-12,0,3),c(12,-12,3),c(12,12,3),l(15,-12,32,-12),l(15,12,32,12),l(-9,-1.5,9,-10.5));
  sw('dpst','二極スイッチ DPST',{A:[-32,-9],B:[32,-9],C:[-32,13],D:[32,13]},
    [-9,13].map(y=>[l(-32,y,-12,y,12,y-11),dot(-12,y),dot(12,y),l(12,y,32,y)]),series(4,i=>l(0,6*i-14,0,6*i-10)));
  const push=[l(0,-21,0,-7),l(-8,-21,8,-21)];
  sw('button-no','押しボタン・常開 NO',pair(),contacts,push,l(-15,-7,15,-7));
  sw('button-nc','押しボタン・常閉 NC',pair(),contacts,push,l(0,-7,0,3),l(-15,3,15,3));
  sw('limit-switch','リミットスイッチ',pair(),contacts,a,l(1,-8,1,-19),c(1,-23,4));
  sw('reed','リードスイッチ',pair(),c(0,0,24,11),l(-32,0,-14,0,7,-3),l(32,0,14,0,-7,3));
  sw('float-switch','フロートスイッチ',pair(),contacts,a,l(1,-8,1,17),c(1,22,9,5));
  sw('thermal-switch','温度スイッチ',pair(),contacts,a,l(0,-8,0,13,12,13),tag('T',-10,13,.8));
  const no=[leads(-6),l(-6,-13,-6,13),l(6,-13,6,13)];
  sw('contact-no','a接点・常開 ラダー',pair(),no);
  sw('contact-nc','b接点・常閉 ラダー',pair(),no,l(-14,13,14,-13));
  sw('contact-rise','立上り検出 ラダー',pair(),no,arrow(0,10,0,-10,5));
  sw('contact-fall','立下り検出 ラダー',pair(),no,arrow(0,-10,0,10,5));
  const relay=[leads(-15),box(-15,-11,15,11)];
  sw('relay','リレーコイル',pair('A1','A2'),relay,tag('K'));
  sw('timer','タイマーコイル',pair('A1','A2'),relay,tag('T'));
  const output=[leads(-16),arc(-4,0,12,115,245,17),arc(4,0,12,-65,65,17)];
  sw('output','出力コイル ラダー',pair(),output);
  sw('set-coil','セットコイル ラダー',pair(),output,tag('S'));
  sw('reset-coil','リセットコイル ラダー',pair(),output,tag('R'));
  sw('fuse','ヒューズ',pair(),box(-16,-6,16,6),l(-32,0,32,0));
  sw('breaker','遮断器 ブレーカー CB',pair(),leads(-14),arc(0,0,14,180,360),dot(-14,0),dot(14,0));
  sw('isolator','断路器 DS',pair(),leads(-12),l(-12,0,10,-14),l(12,-5,12,5),l(-12,-5,-12,5));
  sw('surge','避雷器 SPD',pair(),leads(-14),box(-14,-10,14,10),l(-9,0,1,-6,-1,6,9,0));
  sw('spark-gap','放電ギャップ',pair(),leads(-13),l(-13,0,-3,-9),l(13,0,3,9));

  const gate=group('論理・増幅・変換');
  const two={A:[-32,-9],B:[-32,9],Y:[32,0]},one=pair('A','Y');
  const inputs=x=>[l(-32,-9,x,-9),l(-32,9,x,9)];
  const d=[l(0,-18,-16,-18,-16,18,0,18),arc(0,0,18,-90,90)];
  const or=[curve(-17,-18,1,-18,11,-12,18,0,11,12,1,18,-17,18),curve(-17,18,-9,6,-9,-6,-17,-18)];
  const tri=l(-15,-18,18,0,-15,18,-15,-18);
  for(const inv of [false,true]){
    const out=inv?[c(21.5,0,3.5),l(25,0,32,0)]:l(18,0,32,0);
    gate(inv?'not':'buffer',inv?'NOT インバータ':'バッファ',one,tri,l(-32,0,-15,0),out);
    gate(inv?'nand':'and',inv?'NAND 否定論理積':'AND 論理積',two,inputs(-16),d,out);
    gate(inv?'nor':'or',inv?'NOR 否定論理和':'OR 論理和',two,inputs(-12.5),or,out);
    gate(inv?'xnor':'xor',inv?'XNOR 一致':'XOR 排他的論理和',two,inputs(-12.5),or,curve(-23,18,-15,6,-15,-6,-23,-18),out);
  }
  const amp=[tri,inputs(-15),l(18,0,32,0)];
  gate('opamp','演算増幅器 オペアンプ',{'+':[-32,-9],'−':[-32,9],OUT:[32,0]},amp,plus(-9,-8,3),l(-12,8,-6,8));
  gate('opamp-powered','オペアンプ・電源端子付き',{'+':[-32,9],'−':[-32,-9],OUT:[32,0],VCC:[0,-32],VEE:[0,32]},
    amp,plus(-9,8,3),l(-12,-8,-6,-8),l(0,-32,0,-10),l(0,10,0,32));
  gate('schmitt','シュミットトリガ',one,tri,leads(-15,18),l(-10,5,-5,5,-5,-5,3,-5),l(-10,5,0,5,0,-5));
  gate('tristate','三状態バッファ',{...one,EN:[0,-32]},tri,leads(-15,18),l(0,-32,0,-10));
  gate('sum','加算点',{...one,B:[0,32]},c(0,0,15),leads(-15),l(0,15,0,32),cross(0,0,10),plus(-8,0,2),plus(0,8,2));
  gate('multiplier','乗算器',{...one,B:[0,32]},c(0,0,15),leads(-15),l(0,15,0,32),cross(0,0,6));
  gate('flip-flop','Dフリップフロップ',{D:[-32,-10],CLK:[-32,10],Q:[32,-10],nQ:[32,10]},
    box(-18,-20,18,20),l(-32,-10,-18,-10),l(-32,10,-18,10),l(-18,5,-11,10,-18,15),
    l(18,-10,32,-10),c(21,10,3),l(24,10,32,10),tag('D',-10,-10,.7),tag('Q',10,-10,.7),tag('Q',10,10,.7));
  gate('mux','マルチプレクサ MUX',{...two,S:[0,32]},inputs(-16),l(-16,-22,16,-12,16,12,-16,22,-16,-22),l(16,0,32,0),l(0,17,0,32),tag('MUX',-1,0,.65));
  for(const label of ['ADC','DAC','CPU','PLC','PWM','INV']){
    gate(label.toLowerCase(),label+' ブロック',pair('IN','OUT'),leads(-21),box(-21,-14,21,14),tag(label));
  }

  const meter=group('計器・回転機・音響');
  for(const [id,name,mark] of [
    ['voltmeter','電圧計','V'],['ammeter','電流計','A'],['wattmeter','電力計','W'],['frequency','周波数計','HZ'],
    ['motor','電動機 モーター','M'],['generator','発電機','G'],['wh','電力量計','WH'],
    ['tachometer','回転速度計','RPM'],['power-factor','力率計','PF']
  ])meter(id,name,pair(),leads(-18),c(0,0,18),tag(mark,0,0,mark.length>1 ? .82 : 1.5));
  meter('galvanometer','検流計',pair(),leads(-18),c(0,0,18),tag('G',0,-1,1.3),l(-7,11,7,11));
  meter('indicator','指示計・針式',pair(),leads(-18),c(0,0,18),arrow(-6,9,9,-10,6));
  meter('oscilloscope','オシロスコープ',pair(),leads(-22),box(-22,-16,22,16),l(-16,6,-10,6,-10,-6,0,-6,0,6,10,6,10,-6,16,-6));
  meter('lamp','表示灯 電球',pair(),leads(-16),c(0,0,16),cross(0,0,11.3));
  meter('heater','電熱器 ヒーター',pair(),leads(-21),box(-21,-12,21,12),series(4,i=>l(-18+10*i,9,-12+10*i,-9)));
  const aud={'+':[-32,-6],'−':[-32,6]},feed=[l(-32,-6,-12,-6),l(-32,6,-12,6)];
  meter('speaker','スピーカー',aud,feed,box(-12,-10,-3,10),l(-3,-10,15,-22,15,22,-3,10));
  meter('buzzer','ブザー',aud,feed,box(-12,-13,-4,13),arc(-4,0,13,-90,90),arc(4,0,13,-50,50),arc(4,0,20,-50,50));
  meter('mic','マイクロホン',aud,feed,c(0,0,13.5),l(14,-16,14,16));
  meter('bell','電鈴 ベル',pair(),leads(-18),arc(0,0,18,180,360),l(-21,0,21,0),dot(0,6,3));
  meter('headphones','ヘッドホン',{L:[-12,32],R:[12,32]},arc(0,0,18,180,360),box(-18,0,-9,15),box(9,0,18,15),l(-12,15,-12,32),l(12,15,12,32));
}
