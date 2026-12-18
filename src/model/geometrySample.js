// Only opened explicitly with ?example=geometry. The five drawings remain
// ordinary selectable SVG entities, including the two discontinuous NURBS arcs.
export const geometrySample = `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="400" viewBox="0 0 780 400">
  <text x="34" y="40" font-size="16" fill="#34465d">寸法拘束</text>
  <polyline id="bracket" points="45,155 45,85 185,85 185,140" stroke="#13655e" fill="none" stroke-width="5"
    data-vector-constraints='{"version":1,"count":4,"fixed":[0],"constraints":[{"type":"distance","a":0,"b":1,"value":70},{"type":"vertical","a":0,"b":1},{"type":"horizontal","a":1,"b":2},{"type":"distance","a":1,"b":2,"value":140},{"type":"vertical","a":2,"b":3}]}'/>
  <text x="284" y="40" font-size="16" fill="#34465d">厳密な交点</text>
  <line x1="300" y1="145" x2="460" y2="65" stroke-width="5" stroke="#12668b"/>
  <line x1="300" y1="65" x2="460" y2="165" stroke-width="5" stroke="#c66337"/>
  <text x="536" y="40" font-size="16" fill="#34465d">品質メッシュ</text>
  <polygon points="550,68 729,68 729,113 665,113 665,176 550,176" fill="#deefed" stroke="#13655e" stroke-width="3"/>
  <text x="34" y="242" font-size="16" fill="#34465d">ベジェ曲線のGPU描画</text>
  <path d="M42 338 Q106 218 166 314 C220 396 251 228 336 296" stroke-width="5" stroke="#8b4c81" fill="none"/>
  <text x="422" y="242" font-size="16" fill="#34465d">NURBSの枝比較</text>
</svg>`;

export const sampleNurbs = {
  degree:2,points:[{x:428,y:345},{x:428,y:272},{x:550,y:272},{x:592,y:272},{x:718,y:272},{x:718,y:345}],
  weights:[1,Math.SQRT1_2,1,1,Math.SQRT1_2,1],knots:[0,0,0,1,1,1,2,2,2]
};
