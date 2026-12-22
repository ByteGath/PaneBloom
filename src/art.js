(() => {
  'use strict';
  const PB=globalThis.PB ??= {};
  // Original single-stroke paths on a 24-pixel grid.
  const paths={
    mixer:'M4 4v4m0 5v7M12 4v10m0 5v1M20 4v1m0 5v10M2 8h4v5H2zM10 14h4v5h-4zM18 5h4v5h-4z',
    gamepad:'M7.5 6h9c3 0 4 2 4.6 5.5l.85 5C22.4 19.7 19.5 21 17.6 19l-2.9-3H9.3l-2.9 3C4.5 21 1.6 19.7 2.05 16.5l.85-5C3.5 8 4.5 6 7.5 6ZM7.6 9v4m-2-2h4M15 12h.2M17.7 9.8h.2',
    mic:'M8.6 5.5a3.4 3.4 0 0 1 6.8 0v6a3.4 3.4 0 0 1-6.8 0ZM5 11.4a7 7 0 0 0 14 0M12 18.5v3M9 21.5h6',
    volume:'M3 9h4l5-4v14l-5-4H3ZM15.6 9a4.4 4.4 0 0 1 0 6M18.6 5.8a8.6 8.6 0 0 1 0 12.4',
    headphones:'M3.2 15v-2.7a8.8 8.8 0 0 1 17.6 0V15M3.2 14q0-1 1-1h2.6q1 0 1 1v5q0 1-1 1H5.2a2 2 0 0 1-2-2ZM20.8 14q0-1-1-1h-2.6q-1 0-1 1v5q0 1 1 1h1.6a2 2 0 0 0 2-2Z',
    record:'M5.25 12a6.75 6.75 0 1 0 13.5 0a6.75 6.75 0 1 0-13.5 0',
    play:'M6.5 4.5L19 12 6.5 19.5Z',
    moon:'M21 14.5A9.3 9.3 0 1 1 9.5 3a9.2 9.2 0 0 0 11.5 11.5Z',
    sun:'M7.5 12a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
    bolt:'M13 2 4 14h7l-1 8L20 9h-8Z',
    check:'M4 12.5 9.5 18 20 6.5',
    star:'M12 2.3l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 18l-6.2 3.4L7 14.5 2 9.6l6.9-1Z'
  };
  PB.iconPath=name=>Object.hasOwn(paths,name)?paths[name]:'';
  const colors={
    iris:    ['#17163E','#7764F1','#342891','#14133B','#4533BC','#7E72FF','#94C9FF','#E6DFFF','#E979EA','#481AA3','#161136'],
    lagoon:  ['#042036','#15AFA0','#024965','#07203F','#09547B','#2497CE','#6DFFD5','#D8FAFF','#46E3EC','#075387','#021835'],
    ember:   ['#651B4A','#FF8A56','#9C3658','#5C1233','#CD3E65','#FD8172','#FFD5A1','#FFF1CC','#FFA769','#8B284B','#36173F'],
    midnight:['#191B27','#191B27','#191B27'],
    paper:   ['#EEEFF5','#EEEFF5','#EEEFF5']
  };
  PB.stops=key=>colors[key].slice(0,3);
  function gradient(id,coords,stops) {
    return '<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="'+coords[0]+'" y1="'+coords[1]+'" x2="'+coords[2]+'" y2="'+coords[3]+'">'+
      stops.map(([n,c])=>'<stop offset="'+n+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
  }
  // Use the same paths and colors for SVG, WPF and Avalonia.
  PB.ribbons=key=>{
    const [a,b,c,d,e,f,g,h,i,j,k]=colors[key];
    if (!d) return [];
    return [
      {name:'bg',axis:[118,0,608,539],stops:[[0,a],[.49,e],[1,k]],path:'M0 0H720V536H0Z',opacity:1},
      {name:'sky',axis:[18,368,362,28],stops:[[0,c],[.38,f],[.78,g],[1,b]],path:'M-40 19C130 202 275 -168 507 30C584 95 573 311 350 351S115 565 -40 449Z',opacity:.72},
      {name:'silk',axis:[13,66,220,274],stops:[[0,d],[.27,e],[.55,f],[.73,g],[.86,h],[1,b]],path:'M-14 -6C79 171 195 31 335 26C143 41 221 301 -19 370Z',opacity:1},
      {name:'wave',axis:[55,250,223,431],stops:[[0,g],[.14,f],[.38,e],[.73,d],[1,k]],path:'M-20 296C115 313 201 174 233 107C133 290 413 414 193 554L-20 552Z',opacity:1},
      {name:'turn',axis:[285,126,643,294],stops:[[0,k],[.43,c],[.68,f],[.9,i],[1,h]],path:'M-28 454C134 492 290 365 395 235C517 85 624 134 649 -12H778V559H-28Z',opacity:.92},
      {name:'flare',axis:[535,201,710,409],stops:[[0,c],[.4,f],[.67,i],[.83,h],[1,j]],path:'M100 550C347 433 318 261 528 231C664 212 623 86 756 38V562Z',opacity:1},
      {name:'drape',axis:[378,478,660,210],stops:[[0,d],[.39,j],[.72,b],[.98,i]],path:'M-26 562C222 506 271 481 401 385C553 272 625 349 742 126V563Z',opacity:1},
      {name:'base',axis:[433,346,660,564],stops:[[0,g],[.19,b],[.45,e],[.78,d],[1,k]],path:'M161 561C338 497 462 372 586 412C642 430 724 325 763 307V565Z',opacity:1},
    ];
  };
  PB.artwork=(key,prefix='pb')=>{
    const bands=PB.ribbons(key);
    if (!bands.length) return '';
    const g=colors[key][6],h=colors[key][7];
    const id=name=>prefix+'-'+name;
    return `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 536" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <defs>
        ${bands.map(s=>gradient(id(s.name),s.axis,s.stops)).join('')}
        <radialGradient id="${id('aura')}"><stop stop-color="${g}"/><stop offset="1" stop-color="${g}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="720" height="536" fill="url(#${id('bg')})"/>
      <ellipse cx="48" cy="108" rx="427" ry="338" fill="url(#${id('aura')})" opacity=".42"/>
      ${bands.slice(1).map(s=>`<path d="${s.path}" fill="url(#${id(s.name)})" opacity="${s.opacity}"/>`).join('')}
      <path d="M-8 296C115 313 201 174 233 107M382 399C548 273 625 349 742 126M214 537C376 462 462 372 586 412C642 430 724 325 763 307" stroke="${h}" stroke-opacity=".45" fill="none" stroke-width="1.1"/>
    </svg>`;
  };
})();
