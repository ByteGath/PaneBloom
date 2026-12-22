(() => {
  'use strict';
  const P=globalThis.PB;
  const frame=(name,background)=>P.frame(name,720,536,background);

  function compose(doc, box, controls) {
    const [x,y,w,h,style]=box;
    doc.nodes.push(P.newNode('panel','panel',{name:'Glass panel',x,y,w,h,...style}));
    for (const [type,id,text,left,top,width,height,props] of controls) {
      doc.nodes.push(P.newNode(type,id,{
        parent:'panel',name:text || P.typeNames[type],text,
        x:x+left,y:y+top,w:width,h:height,...props
      }));
    }
    return P.validate(doc);
  }

  function studio() {
    return compose(frame('Studio mixer','iris'),[166,70,388,396,{
      fill:'#252343',opacity:43,blur:23,lens:64,radius:28,borderOpacity:38,shadow:52
    }],[
      ['text','title','Audio mixer',30,25,328,38,{icon:'mixer',size:25,weight:600}],
      ['slider','game','Game audio',30,87,328,55,{icon:'gamepad',value:76,fill:'#CDB9FF'}],
      ['slider','mic','Microphone',30,160,328,55,{icon:'mic',value:54,fill:'#CDB9FF'}],
      ['switch','monitor','Monitor audio',30,235,328,40,{icon:'headphones',fill:'#B79AFF',on:true}],
      ['button','record','Start recording',30,308,328,56,{
        icon:'record',altText:'Stop recording',radius:16,fill:'#FCFBFF',shadow:20,motion:'lift'
      }]
    ]);
  }

  function focus() {
    return compose(frame('Focus mode','lagoon'),[156,62,408,412,{
      fill:'#092631',opacity:54,blur:19,lens:45,radius:34,borderOpacity:44
    }],[
      ['text','title','Focus mode',32,27,344,40,{icon:'moon',size:26}],
      ['input','topic','',32,93,344,50,{altText:'What are you working on?',name:'Session name'}],
      ['slider','ambience','Ambient sound',32,169,344,55,{icon:'volume',value:35,fill:'#8AEBD1'}],
      ['switch','quiet','Silence notifications',32,249,344,40,{on:false,fill:'#6FDCC5'}],
      ['button','start','Start session',32,323,344,56,{
        icon:'play',altText:'End session',radius:28,fill:'#A7F5DA',color:'#0E393C',motion:'glow'
      }]
    ]);
  }

  function light() {
    const ink='#31253F';
    return compose(frame('Daylight','ember'),[178,109,364,318,{
      fill:'#FFFFFF',opacity:77,blur:24,radius:30,borderOpacity:66,shadow:46
    }],[
      ['text','title','Display',30,24,304,40,{icon:'sun',size:26,color:ink}],
      ['slider','brightness','Brightness',30,87,304,54,{icon:'none',value:82,fill:'#B74E39',color:ink}],
      ['switch','night','Warm colors',30,163,304,40,{on:true,fill:'#BB5239',color:ink}],
      ['button','save','Use this profile',30,233,304,54,{
        icon:'none',altText:'Profile active',radius:15,fill:ink,color:'#FFFFFF',motion:'press'
      }]
    ]);
  }
  P.samples = {studio,focus,light,blank:()=>frame('Untitled','midnight')};
})();
