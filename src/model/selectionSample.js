// Shared by the editor and the selection article. Keep each example editable.
export const selectionSample = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200">
  <defs>
    <mask id="hole">
      <rect width="200" height="200" fill="white"/>
      <circle cx="100" cy="100" r="36"/>
    </mask>
    <clipPath id="porthole">
      <circle cx="300" cy="100" r="70"/>
    </clipPath>
    <filter id="print" x="-10%" y="-10%" width="150%" height="160%">
      <feOffset in="SourceAlpha" dx="15" dy="18" result="offset"/>
      <feFlood flood-color="#204967"/>
      <feComposite in2="offset" operator="in"/>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect id="band" x="12" y="80" width="176" height="40" rx="20" fill="#167ea5"/>
  <g id="ring" mask="url(#hole)">
    <circle cx="100" cy="100" r="70" fill="#e15031"/>
    <path d="M100 100 75 40Q100 30 125 40Z M100 100 160 75Q170 100 160 125Z M100 100 125 160Q100 170 75 160Z M100 100 40 125Q30 100 40 75Z" fill="#ffefd1"/>
    <circle cx="100" cy="100" r="39" fill="none" stroke="#ac392c" stroke-width="6"/>
  </g>
  <g id="sea" clip-path="url(#porthole)">
    <rect x="215" y="15" width="170" height="170" fill="#ffbf54"/>
    <circle cx="324" cy="77" r="23" fill="#fff3ca"/>
    <path d="M215 105 266 57 319 105 345 86 385 114 V185 H215Z" fill="#cb533d"/>
    <path d="M215 100 Q268 85 305 105 T385 100 V185 H215Z" fill="#11778b"/>
    <path d="M215 150 Q256 111 305 129 T385 126 V185 H215Z" fill="#193f60"/>
    <path d="M277 111H317 M302 120H329 M279 139H306" stroke="#ffefbc" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g id="letter" filter="url(#print)">
    <rect x="420" y="40" width="140" height="104" rx="10" fill="#e46d40"/>
    <path d="M421 137 490 79 559 137 Q558 144 550 144 H430 Q423 144 421 137Z" fill="#ffaf42"/>
    <path d="M420 50 Q420 40 430 40 H550 Q560 40 560 50 L497 103 Q490 108 483 103Z" fill="#ffdb7e"/>
    <circle cx="490" cy="101" r="16" fill="#c73832"/>
    <path d="m490 91 3 7 8 1-6 5 2 7-7-4-7 4 2-7-6-5 8-1Z" fill="#fff1c2"/>
  </g>
</svg>`;
