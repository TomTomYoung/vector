// All dimensions are design units in a 64 × 64 cell. Each contour is
// an ordinary penPaths stroke, including the lettering. No font dependency.
export const curve=(...points)=>({points});
export function line(x,y,...rest){
  const points=[x,y];
  for(let i=0;i<rest.length;i+=2){
    const a=rest[i],b=rest[i+1];
    points.push(x,y,a,b,a,b);
    x=a;y=b;
  }
  return {points};
}
export const box=(x,y,r,b)=>line(x,y,r,y,r,b,x,b,x,y);
export const solid=stroke=>({...stroke,solid:true});
export const wedge=(...p)=>solid(line(...p,...p.slice(0,2)));
export function arc(x,y,r,from,to,h=r){
  const count=Math.ceil(Math.abs(to-from)/90), step=(to-from)*Math.PI/(180*count);
  const k=4/3*Math.tan(step/4), start=from*Math.PI/180;
  const at=(t,d=0)=>[x+r*(Math.cos(t)-d*Math.sin(t)),y+h*(Math.sin(t)+d*Math.cos(t))];
  const points=at(start);
  for(let i=0;i<count;i++){
    const t=start+i*step;
    points.push(...at(t,k),...at(t+step,-k),...at(t+step));
  }
  return {points};
}
export const circle=(x,y,r,h=r)=>arc(x,y,r,0,360,h);
export const dot=(x,y,r=2)=>solid(circle(x,y,r));
export const plus=(x,y,s=4)=>[line(x-s,y,x+s,y),line(x,y-s,x,y+s)];
export const cross=(x,y,s=4)=>[line(x-s,y-s,x+s,y+s),line(x+s,y-s,x-s,y+s)];
export const leads=(a,b=-a)=>[line(-32,0,a,0),line(b,0,32,0)];
export const pair=(a='1',b='2')=>({[a]:[-32,0],[b]:[32,0]});
export const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
export function arrow(x,y,a,b,s=5){
  const d=Math.hypot(a-x,b-y),u=s*(a-x)/d,v=s*(b-y)/d;
  return [line(x,y,a,b),wedge(a,b,a-u-v*.48,b-v+u*.48,a-u+v*.48,b-v-u*.48)];
}
// Small monoline inscriptions for instrument tags and plan symbols.
const glyphs={
  A:[[0,12,4,0,8,12],[2,7,6,7]],B:[[0,0,0,12,6,12,8,10,8,8,6,6,0,6,6,6,8,4,8,2,6,0,0,0]],
  C:[[8,2,6,0,2,0,0,2,0,10,2,12,6,12,8,10]],D:[[0,0,0,12,5,12,8,9,8,3,5,0,0,0]],
  E:[[8,0,0,0,0,12,8,12],[0,6,6,6]],F:[[8,0,0,0,0,12],[0,6,6,6]],
  G:[[8,2,6,0,2,0,0,2,0,10,2,12,8,12,8,7,5,7]],H:[[0,0,0,12],[8,0,8,12],[0,6,8,6]],
  I:[[0,0,8,0],[4,0,4,12],[0,12,8,12]],J:[[0,9,3,12,6,12,8,10,8,0,2,0]],
  K:[[0,0,0,12],[8,0,0,7],[3,5,8,12]],L:[[0,0,0,12,8,12]],
  M:[[0,12,0,0,4,7,8,0,8,12]],N:[[0,12,0,0,8,12,8,0]],
  O:[[0,2,2,0,6,0,8,2,8,10,6,12,2,12,0,10,0,2]],P:[[0,12,0,0,6,0,8,2,8,5,6,7,0,7]],
  Q:[[0,2,2,0,6,0,8,2,8,10,6,12,2,12,0,10,0,2],[5,8,9,13]],
  R:[[0,12,0,0,6,0,8,2,8,5,6,7,0,7],[4,7,8,12]],S:[[8,1,6,0,2,0,0,2,0,4,2,6,6,6,8,8,8,10,6,12,2,12,0,11]],
  T:[[0,0,8,0],[4,0,4,12]],U:[[0,0,0,10,2,12,6,12,8,10,8,0]],
  V:[[0,0,4,12,8,0]],W:[[0,0,1,12,4,6,7,12,8,0]],X:[[0,0,8,12],[8,0,0,12]],
  Y:[[0,0,4,6,8,0],[4,6,4,12]],Z:[[0,0,8,0,0,12,8,12]],
  1:[[1,3,4,0,4,12],[0,12,8,12]],2:[[0,2,2,0,6,0,8,2,8,4,0,12,8,12]],
  3:[[0,0,8,0,4,5,8,7,8,10,6,12,0,12]],4:[[6,12,6,0,0,8,8,8]]
};
export const tag=(text,x=0,y=0,s=1)=>[...text].map((c,i)=>glyphs[c].map(p=>
  line(...p.map((n,j)=>j%2?y+(n-6)*s:x+(n-4+(i-(text.length-1)/2)*12)*s))));
