/* Ten independent, client-only studies. No dependencies, telemetry, or lab data.
   Only the selected study is mounted. All handlers/observers/RAF are disposed. */
(function () {
  "use strict";
  const root=document.querySelector(".ix"), stage=document.getElementById("ix-stage");
  if(!root||!stage)return;
  const controls=document.getElementById("ix-controls"), status=document.getElementById("ix-status");
  const motion=document.getElementById("ix-motion"), mq=matchMedia("(prefers-reduced-motion: reduce)");
  const links=[...root.querySelectorAll("[data-ix]")];
  let paused=mq.matches, cleanup=[], current="", activeRender=null;
  const C={bg:"#08111e",fg:"#e6f3ff",muted:"#a4b6cd",blue:"#63d3ff",amber:"#f0a848",green:"#69dfbc",rose:"#ff7796"};
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mod=(x,n)=>((x%n)+n)%n;
  const lerp=(a,b,t)=>a+(b-a)*t;
  function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
  function listen(target,type,handler,opts){target.addEventListener(type,handler,opts);cleanup.push(()=>target.removeEventListener(type,handler,opts));}
  function say(t){if(status.textContent!==t)status.textContent=t;}
  function button(t,fn){const b=el("button","",t);b.type="button";controls.append(b);listen(b,"click",fn);return b;}
  function range(label,max,initial,fn,step=1){const l=el("label"),s=el("span","",label),i=document.createElement("input");i.type="range";i.min=0;i.max=max;i.value=initial;i.step=step;i.setAttribute("aria-label",label);l.append(s,i);controls.append(l);listen(i,"input",()=>fn(Number(i.value)));return i;}
  function syncMotion(){motion.textContent=paused?"Enable motion":"Pause motion";motion.setAttribute("aria-pressed",String(paused));root.toggleAttribute("data-paused",paused);if(activeRender)activeRender();}
  motion.addEventListener("click",()=>{paused=!paused;syncMotion();});
  mq.addEventListener?.("change",e=>{paused=e.matches;syncMotion();});
  function reset(){for(const fn of cleanup.splice(0))fn();stage.replaceChildren();controls.replaceChildren();status.textContent="";activeRender=null;}
  function frameLoop(draw){let id=0,visible=true,last=0;let destroyed=false;
    function tick(t){id=0;if(destroyed)return;const dt=last?Math.min(.035,(t-last)/1000):1/60;last=t;const animate=draw(paused?0:dt,t)!==false;if(animate&&!paused&&visible&&!document.hidden)id=requestAnimationFrame(tick);}
    function wake(){if(destroyed||id)return;last=0;id=requestAnimationFrame(tick);}
    const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)wake();else{cancelAnimationFrame(id);id=0;}});
    io.observe(stage);listen(document,"visibilitychange",()=>{if(document.hidden){cancelAnimationFrame(id);id=0;}else if(visible)wake();});
    cleanup.push(()=>{destroyed=true;cancelAnimationFrame(id);io.disconnect();});
    activeRender=wake;wake();return wake;
  }
  function canvas(label){const cv=el("canvas");cv.setAttribute("role","img");cv.setAttribute("aria-label",label);stage.append(cv);const ctx=cv.getContext("2d");if(!ctx){stage.append(el("p","ix-fallback","Canvas is unavailable on this device."));return null;}
    let w=1,h=1;function resize(){const r=stage.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.75);w=Math.max(1,r.width);h=Math.max(1,r.height);cv.width=Math.round(w*d);cv.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);activeRender?.();}
    const ro=new ResizeObserver(resize);ro.observe(stage);cleanup.push(()=>ro.disconnect());resize();
    return {cv,ctx,get w(){return w;},get h(){return h;}};
  }
  function pointer(cv,cb){function event(e){const r=cv.getBoundingClientRect();cb(e.clientX-r.left,e.clientY-r.top,e);}listen(cv,"pointermove",event);listen(cv,"pointerdown",event);}
  function line(ctx,a,b,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
  function label(ctx,s,x,y,size=12,color=C.muted,align="left"){ctx.fillStyle=color;ctx.font="600 "+size+"px ui-monospace,monospace";ctx.textAlign=align;ctx.fillText(s,x,y);}
  function disk(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  function grid(ctx,w,h){ctx.fillStyle=C.bg;ctx.fillRect(0,0,w,h);ctx.strokeStyle="#27405a55";ctx.lineWidth=1;ctx.beginPath();for(let x=0;x<w;x+=28){ctx.moveTo(x,0);ctx.lineTo(x,h);}for(let y=0;y<h;y+=28){ctx.moveTo(0,y);ctx.lineTo(w,y);}ctx.stroke();}
  function round(ctx,x,y,w,h,r=8){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);}
  const projects=[
    ["SECRYPT 2026","Published UDP / QUIC research","research.html"],
    ["FlowSentry","Confidence-aware intrusion detection","flowsentry.html"],
    ["IoT IDS","Four-protocol research direction","ids.html"],
    ["LedgerSentry","Risk and abstention","ledgersentry.html"],
    ["IMIC","Community website","imic.html"],
    ["Method","Research and agent orchestration","method.html"]
  ];
  function network(ctx,w,h,overlay){
    grid(ctx,w,h);
    const nodes=[[.20,.39,"Sensor"],[.31,.71,"Light"],[.70,.37,"Lock"],[.78,.69,"Hub"],[.50,.53,"Gateway"]];
    ctx.strokeStyle="#55728c";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(w*.13,h*.40);ctx.lineTo(w*.5,h*.15);ctx.lineTo(w*.87,h*.40);ctx.lineTo(w*.87,h*.84);ctx.lineTo(w*.13,h*.84);ctx.closePath();ctx.stroke();
    nodes.forEach(([x,y,n],i)=>{const px=x*w,py=y*h;if(overlay&&i<4){line(ctx,[px,py],[w*.5,h*.53],C.blue,1.5);disk(ctx,px,py,19,"#63d3ff22");}
      round(ctx,px-12,py-12,24,24,6);ctx.fillStyle=overlay?"#183f58":"#263446";ctx.fill();ctx.strokeStyle=overlay?C.blue:"#8395aa";ctx.stroke();disk(ctx,px,py,3,overlay?C.green:C.muted);label(ctx,n,px,py+30,10,C.fg,"center");});
    label(ctx,overlay?"LOGICAL NETWORK / ILLUSTRATION":"PHYSICAL DEVICES / ILLUSTRATION",14,22,10,overlay?C.blue:C.muted);
  }
  function liquid(){const s=canvas("Conceptual smart home: move or click to reveal its logical network");if(!s)return;
    let trails=[],full=false,last=null;const mask=document.createElement("canvas"),layer=document.createElement("canvas"),mc=mask.getContext("2d"),lc=layer.getContext("2d");
    function stir(x,y){const vx=last?clamp(x-last.x,-30,30):0,vy=last?clamp(y-last.y,-30,30):0;last={x,y};for(let i=0;i<4;i++)trails.push({x:x+(i-1.5)*9,y:y+Math.sin(i)*12,vx:vx*.7+(i-1.5)*13,vy:vy*.7+Math.cos(i)*12,age:0,r:34+i*5});if(trails.length>100)trails=trails.slice(-100);activeRender?.();}
    pointer(s.cv,(x,y)=>stir(x,y));listen(s.cv,"pointerleave",()=>{last=null;});
    button("Reveal network",()=>{full=!full;say(full?"Logical network revealed.":"Pointer reveal enabled.");activeRender?.();});
    button("Stir centre",()=>{stir(s.w*.5,s.h*.5);say("Network mask stirred at the centre.");});
    frameLoop(dt=>{const {ctx,w,h}=s;network(ctx,w,h,false);if(full){network(ctx,w,h,true);return false;}
      if(mask.width!==Math.round(w)||mask.height!==Math.round(h)){mask.width=layer.width=Math.round(w);mask.height=layer.height=Math.round(h);}
      mc.clearRect(0,0,w,h);for(const p of trails){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;const fade=Math.max(0,1-p.age/1.4),r=p.r*(.8+p.age*.45);const g=mc.createRadialGradient(p.x,p.y,r*.17,p.x,p.y,r);g.addColorStop(0,"rgba(255,255,255,"+fade+")");g.addColorStop(1,"rgba(255,255,255,0)");mc.fillStyle=g;mc.fillRect(p.x-r,p.y-r,r*2,r*2);}
      trails=trails.filter(p=>p.age<1.4);lc.globalCompositeOperation="source-over";network(lc,w,h,true);lc.globalCompositeOperation="destination-in";lc.drawImage(mask,0,0);lc.globalCompositeOperation="source-over";ctx.drawImage(layer,0,0,w,h);return trails.length>0;
    });say("Move your pointer or tap. Reveal network is a static alternative.");
  }
  const pipeline=[["01 / INPUT","Physical devices","A schematic room containing connected sensors and actuators."],["02 / TRANSPORT","Wireless traffic","BLE, Zigbee, Z-Wave and Wi-Fi are the public research scope."],["03 / OBSERVATION","Independent evidence","Over-the-air, hub-side and network observations are complementary."],["04 / REPRESENTATION","Features and labels","Turn observations into comparable inputs; verify labels against evidence."],["05 / OUTPUT","Confidence and evaluation","Evaluate detector predictions on held-out data; report uncertainty."]];
  function flythrough(){const view=el("div","ix-perspective"),world=el("div","ix-world");view.append(world);stage.append(view);let pos=0,target=0;
    const cards=pipeline.map(([k,t,d],i)=>{const e=el("article","ix-flight-card");e.append(el("span","ix-kicker",k),el("b","",t),el("p","",d));const bars=el("div","ix-bars");bars.setAttribute("aria-hidden","true");for(let j=0;j<22;j++){const b=el("i");b.style.setProperty("--h",(15+((j*37+i*29)%85))+"%");bars.append(b);}e.append(bars);world.append(e);return e;});
    function set(n){target=clamp(n,0,4);slider.value=String(target);say(pipeline[Math.round(target)][1]+": "+pipeline[Math.round(target)][2]);activeRender?.();}
    button("Previous",()=>set(Math.round(target)-1));const slider=range("Travel through stages",4,0,set,.01);button("Next",()=>set(Math.round(target)+1));
    frameLoop(dt=>{pos=paused?target:lerp(pos,target,Math.min(1,dt*8));if(Math.abs(pos-target)<.001)pos=target;cards.forEach((c,i)=>{const delta=i-pos;c.style.transform="translate(-50%,-50%) translate3d("+delta*36+"px,"+delta*22+"px,"+(-Math.abs(delta)*250)+"px) rotateX("+delta*-5+"deg)";c.style.opacity=String(clamp(1-Math.abs(delta)*.35,0,1));c.style.zIndex=String(100-Math.round(Math.abs(delta)*10));const isActive=i===Math.round(target);c.classList.toggle("active",isActive);c.setAttribute("aria-hidden",String(!isActive));});return pos!==target;});set(0);
  }
  function momentum(){const s=canvas("Physical simulation of protocol-labelled objects");if(!s)return;let bodies=[];
    const names=["BLE","Zigbee","Z-Wave","Wi-Fi","IP","ML"];
    function init(){bodies=names.map((n,i)=>({name:n,x:s.w*(.24+.26*(i%3)),y:s.h*(.28+.39*Math.floor(i/3)),vx:0,vy:0,r:Math.min(37,s.w*.079),c:[C.blue,C.green,C.amber,C.rose,"#b8b8ff","#b2d7ff"][i]}));activeRender?.();}
    function kick(x,y){for(const b of bodies){let dx=b.x-x,dy=b.y-y,d=Math.max(1,Math.hypot(dx,dy)),f=Math.max(0,1-d/150)*420;if(d<3){dx=1;dy=-1;d=Math.SQRT2;}b.vx+=dx/d*f;b.vy+=dy/d*f;}activeRender?.();}
    button("Impulse",()=>{if(paused){bodies.forEach((b,i)=>{b.x=clamp(b.x+(i%2?22:-22),b.r,s.w-b.r);b.y=clamp(b.y+(i%3-1)*15,b.r+27,s.h-b.r);});activeRender?.();}else kick(s.w/2,s.h/2);say("Applied an illustrative impulse to the objects.");});button("Reset",init);
    pointer(s.cv,(x,y,e)=>{if(e.type==="pointerdown"||e.buttons)kick(x,y);});
    init();frameLoop(dt=>{const {ctx,w,h}=s;grid(ctx,w,h);for(const b of bodies){b.r=Math.min(37,w*.079);b.x+=b.vx*dt;b.y+=b.vy*dt;b.vx*=Math.pow(.55,dt);b.vy*=Math.pow(.55,dt);if(b.x<b.r||b.x>w-b.r){b.x=clamp(b.x,b.r,w-b.r);b.vx*=-.8;}if(b.y<b.r+27||b.y>h-b.r){b.y=clamp(b.y,b.r+27,h-b.r);b.vy*=-.8;}}
      if(dt)for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){const a=bodies[i],b=bodies[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.01,Math.hypot(dx,dy)),sum=a.r+b.r;if(d<sum){const nx=dx/d,ny=dy/d,over=(sum-d)*.51;a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rel<0){const f=-rel*.9;a.vx-=nx*f;a.vy-=ny*f;b.vx+=nx*f;b.vy+=ny*f;}}}
      for(const b of bodies){const g=ctx.createRadialGradient(b.x-b.r*.3,b.y-b.r*.35,2,b.x,b.y,b.r);g.addColorStop(0,b.c);g.addColorStop(1,"#142333");disk(ctx,b.x,b.y,b.r,g);ctx.strokeStyle=b.c;ctx.lineWidth=1;ctx.stroke();label(ctx,b.name,b.x,b.y+4,Math.min(12,b.r*.37),C.fg,"center");}
      label(ctx,"IMPULSE / COLLISION / DAMPING",12,19,10,C.muted);return bodies.some(b=>Math.hypot(b.vx,b.vy)>.4);
    });say("Click or drag inside the scene, or use Impulse. This is a simplified rigid-circle simulation.");
  }
  function particles(){const s=canvas("Synthetic network-shaped particle cloud that disperses and returns");if(!s)return;const N=1600;let points=[],px=-1000,py=-1000,burst=false;
    let seed=17;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    const hubs=[[.5,.5],[.23,.30],[.78,.29],[.26,.73],[.75,.72]];
    for(let i=0;i<N;i++){const j=i%5,a=rnd()*Math.PI*2,r=Math.sqrt(rnd())*.075;let x=hubs[j][0]+Math.cos(a)*r,y=hubs[j][1]+Math.sin(a)*r;if(i%4===0){const k=1+(i/4|0)%4,t=rnd();x=lerp(.5,hubs[k][0],t)+(rnd()-.5)*.018;y=lerp(.5,hubs[k][1],t)+(rnd()-.5)*.025;}points.push({u:x,v:y,x:0,y:0,vx:0,vy:0,c:i%5});}
    function scatter(){burst=true;if(paused){for(const p of points){p.x+=(rnd()-.5)*80;p.y+=(rnd()-.5)*80;}}else for(const p of points){p.vx+=(p.x-s.w*.5)*1.7+(rnd()-.5)*180;p.vy+=(p.y-s.h*.5)*1.7+(rnd()-.5)*180;}say("Synthetic particles dispersed. Use Reassemble to reset.");activeRender?.();}
    button("Scatter",scatter);button("Reassemble",()=>{burst=false;for(const p of points){p.x=p.y=p.vx=p.vy=0;}activeRender?.();say("Network shape restored.");});pointer(s.cv,(x,y)=>{px=x;py=y;activeRender?.();});listen(s.cv,"pointerleave",()=>{px=py=-1000;activeRender?.();});
    frameLoop(dt=>{const {ctx,w,h}=s;grid(ctx,w,h);const scale=Math.min(w,h*1.7);let moving=false;for(const p of points){const tx=w/2+(p.u-.5)*scale,ty=h/2+(p.v-.5)*h;if(!p.x&&!p.y){p.x=tx;p.y=ty;}
      if(dt){const dx=p.x-px,dy=p.y-py,d=Math.max(1,Math.hypot(dx,dy)),f=Math.max(0,1-d/75)*750;p.vx+=(dx/d*f+(tx-p.x)*(burst?3:8))*dt;p.vy+=(dy/d*f+(ty-p.y)*(burst?3:8))*dt;p.vx*=Math.pow(.11,dt);p.vy*=Math.pow(.11,dt);p.x+=p.vx*dt;p.y+=p.vy*dt;}
      if(Math.hypot(p.vx,p.vy)>.35||Math.hypot(p.x-tx,p.y-ty)>.5)moving=true;ctx.fillStyle=[C.blue,C.green,C.amber,C.blue,"#b8b8ff"][p.c];ctx.fillRect(p.x,p.y,p.c===0?2:1.5,p.c===0?2:1.5);}
      label(ctx,"SYNTHETIC NETWORK / "+N+" POINTS",12,20,10,C.muted);return moving;
    });say("This is a synthetic particle system, not measured traffic or model embeddings.");
  }
  function genie(){const list=el("div","ix-genie");list.tabIndex=0;list.setAttribute("aria-label","Scrollable project list");stage.append(list);const items=projects.map(([n,d,href],i)=>{const card=el("article");const a=el("a","",n);a.href=href;card.append(el("span","ix-kicker",String(i+1).padStart(2,"0")+" / PROJECT"),el("h3"),el("p","",d));card.querySelector("h3").append(a);list.append(card);return card;});let last=0,v=0;
    listen(list,"scroll",()=>{v=clamp((list.scrollTop-last)*.8,-25,25);last=list.scrollTop;activeRender?.();},{passive:true});
    button("Scroll up",()=>list.scrollBy({top:-160,behavior:paused?"auto":"smooth"}));button("Scroll down",()=>list.scrollBy({top:160,behavior:paused?"auto":"smooth"}));
    frameLoop(dt=>{v=paused?0:v*Math.pow(.005,dt);if(Math.abs(v)<.05)v=0;const centre=list.scrollTop+list.clientHeight/2;for(const item of items){const dist=(item.offsetTop+item.offsetHeight/2-centre)/list.clientHeight,distortion=Math.abs(v)/25;item.style.transform="scaleX("+(1-.15*distortion*Math.min(1,Math.abs(dist)*2))+") skewY("+clamp(v*dist*.18,-5,5)+"deg) rotateX("+clamp(v*dist,-13,13)+"deg)";}return v!==0;});say("Scroll inside the panel. Cards compress with scroll velocity and settle when it stops.");
  }
  function flip(){const scene=el("div","ix-chip-scene"),chip=el("div","ix-chip"),front=el("div","ix-chip-face"),back=el("div","ix-chip-face back"),caption=el("div","ix-chip-caption");const entries=[["Zigbee","Illustrative low-power mesh board"],["Z-Wave","Illustrative sub-GHz board"],["BLE","Illustrative Bluetooth Low Energy board"],["Wi-Fi","Illustrative IP connectivity board"]];let currentIndex=0,targetIndex=0,angle=0,targetAngle=0,shown=0;chip.append(front,back);scene.append(chip,caption);stage.append(scene);
    function face(node,i){const span=el("span","",entries[i][0]);span.append(el("small","","CONCEPTUAL BOARD"));node.replaceChildren(span);const colors=["#236359","#214c75","#524287","#77602a"];node.style.background="repeating-linear-gradient(90deg,transparent 0 12px,#6aa9ac44 12px 14px,transparent 14px 21px),linear-gradient(140deg,"+colors[i]+",#0a2231)";}
    function turn(direction){targetAngle+=direction*180;targetIndex=mod(Math.round(targetAngle/180),entries.length);activeRender?.();say(entries[targetIndex][0]+": "+entries[targetIndex][1]);}
    button("Previous board",()=>turn(-1));button("Next board",()=>turn(1));face(front,0);face(back,1);
    frameLoop(dt=>{angle=paused?targetAngle:lerp(angle,targetAngle,Math.min(1,dt*7));if(Math.abs(angle-targetAngle)<.15)angle=targetAngle;const segment=Math.floor((angle+90)/180);if(segment!==shown||paused){shown=segment;currentIndex=mod(segment,entries.length);face(mod(segment,2)?back:front,currentIndex);}chip.style.transform="rotateX(17deg) rotateY("+(angle-17)+"deg)";caption.textContent=entries[currentIndex][1];return angle!==targetAngle;});
    say("Use Previous or Next to flip between conceptual wireless boards. Not hardware schematics.");
  }
  function tunnel(){const s=canvas("Perspective tunnel of portfolio project titles");if(!s)return;let travel=0,target=0;function set(v){target=clamp(v,0,5);slider.value=String(target);say("Project: "+projects[Math.round(target)][0]);activeRender?.();}button("Back",()=>set(Math.round(target)-1));const slider=range("Tunnel position",5,0,set,.01);button("Forward",()=>set(Math.round(target)+1));const open=el("a","","Open selected project ↗");controls.append(open);
    frameLoop(dt=>{travel=paused?target:lerp(travel,target,Math.min(1,dt*6));if(Math.abs(travel-target)<.001)travel=target;open.href=projects[Math.round(target)][2];const {ctx,w,h}=s;grid(ctx,w,h);const cx=w/2,cy=h/2;const f=Math.min(w,h)*.65;for(let j=15;j>=0;j--){const z=j+1-mod(travel*2,1),r=f/z;const n=12;ctx.strokeStyle=j%3===0?"#63d3ff66":"#46617c44";ctx.beginPath();for(let k=0;k<=n;k++){const a=k/n*Math.PI*2+.15,x=cx+Math.cos(a)*r*1.7,y=cy+Math.sin(a)*r;if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}
      for(let k=0;k<12;k++){const a=k/12*Math.PI*2+.15;line(ctx,[cx,cy],[cx+Math.cos(a)*w*1.4,cy+Math.sin(a)*h*1.4],"#37536f55");}
      const i=Math.round(travel),frac=travel-i,ww=Math.min(w*.73,350)*(1-Math.abs(frac)*.3),hh=Math.min(h*.34,125);round(ctx,cx-ww/2,cy-hh/2,ww,hh,7);ctx.fillStyle="#10283a";ctx.fill();ctx.strokeStyle=C.blue;ctx.stroke();label(ctx,"PROJECT "+String(i+1).padStart(2,"0")+" / 06",cx,cy-hh*.19,10,C.blue,"center");label(ctx,projects[i][0],cx,cy+hh*.07,Math.min(22,w*.045),C.fg,"center");label(ctx,"MOVE THROUGH THE ARCHIVE",cx,h-17,10,C.muted,"center");return travel!==target;
    });set(0);
  }
  function clip(){const base=el("div","ix-clip-base"),layer=el("div","ix-clip-layer");base.append(el("strong","","From observation"),el("small","","to an explanation"));layer.innerHTML='<svg viewBox="0 0 600 350" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g stroke="#63d3ff" stroke-width="1" opacity=".55" fill="none"><path d="M60 70L195 160 110 290 300 200 470 80 540 260 300 200 195 160"/><path d="M60 70L300 200M110 290L540 260M195 160L470 80"/></g><g fill="#69dfbc"><circle cx="60" cy="70" r="7"/><circle cx="195" cy="160" r="8"/><circle cx="110" cy="290" r="6"/><circle cx="300" cy="200" r="12"/><circle cx="470" cy="80" r="7"/><circle cx="540" cy="260" r="7"/></g></svg>';layer.append(el("strong","","To an explanation."),el("small","","Conceptual evidence network"));stage.append(base,layer);let pos=0,target=0;
    function set(v){target=v;slider.value=String(v);say("Reveal "+Math.round(v*100)+"%.");activeRender?.();}const slider=range("Reveal",1,0,set,.01);button("Open",()=>set(1));button("Close",()=>set(0));
    frameLoop(dt=>{pos=paused?target:lerp(pos,target,Math.min(1,dt*8));if(Math.abs(pos-target)<.001)pos=target;const p=1-pos;layer.style.clipPath="inset("+17*p+"% "+43*p+"% round "+8*p+"px)";return pos!==target;});set(0);
  }
  function carousel(){const scene=el("div","ix-ring"),wheel=el("div","ix-ring-wheel");scene.append(wheel);stage.append(scene);let rotation=0,target=0;const cards=projects.map(([n,d],i)=>{const card=el("article","ix-ring-card");card.append(el("span","ix-kicker",String(i+1).padStart(2,"0")),el("b","",n),el("small","",d));wheel.append(card);return card;});
    const selected=el("a","","Open selected project ↗");function turn(n){target+=n*60;say("Selected: "+projects[mod(Math.round(-target/60),6)][0]);activeRender?.();}button("Previous",()=>turn(1));button("Next",()=>turn(-1));controls.append(selected);let drag=null;
    listen(scene,"pointerdown",e=>{drag=e.clientX;});listen(scene,"pointerup",e=>{if(drag!==null&&Math.abs(e.clientX-drag)>25)turn(e.clientX>drag?1:-1);drag=null;});listen(scene,"pointercancel",()=>{drag=null;});
    frameLoop(dt=>{rotation=paused?target:lerp(rotation,target,Math.min(1,dt*7));if(Math.abs(rotation-target)<.01)rotation=target;const radius=clamp(stage.clientWidth*.29,100,205);wheel.style.transform="rotateX(-9deg) rotateY("+rotation+"deg)";const index=mod(Math.round(-target/60),6);selected.href=projects[index][2];cards.forEach((card,i)=>{card.style.transform="translate(-50%,-50%) rotateY("+(i*60)+"deg) translateZ("+radius+"px)";const delta=mod(i*60+rotation+180,360)-180;card.style.opacity=String(clamp(1-Math.abs(delta)/170,.12,1));card.setAttribute("aria-hidden",String(i!==index));});return rotation!==target;});say("Use Previous or Next, or swipe across the display.");
  }
  function agents(){const board=el("div","ix-agent-board"),header=el("header");header.append(el("span","","BUILD / SIMULATED"),el("span","","NO LIVE AGENTS"));board.append(header);const tasks=[["Capture","Illustrative evidence inputs","Collector"],["Transform","Feature extraction plan","Engineer"],["Validate","Check the data contract","Verifier"],["Report","Summarize the result","Reviewer"]];const tiles=tasks.map(([a,b])=>{const t=el("div","ix-agent-tile");t.append(el("b","",a),el("small","",b));board.append(t);return t;});
    const cursors=tasks.map((t,i)=>{const cursor=el("div","ix-agent-cursor");cursor.style.color=[C.blue,C.green,C.amber,C.rose][i];cursor.style.setProperty("--cursor-color",[C.blue,C.green,C.amber,C.rose][i]);cursor.innerHTML='<svg viewBox="0 0 16 22" aria-hidden="true"><path d="M1 1L14 12 8 13 6 21Z" fill="currentColor" stroke="#08111e"/></svg><span><i></i></span>';cursor.querySelector("i").textContent=t[2];board.append(cursor);return cursor;});stage.append(board);let elapsed=0,playing=false,step=0;
    function render(){const rect=board.getBoundingClientRect();tiles.forEach((t,i)=>{t.classList.toggle("done",i<step);const r=t.getBoundingClientRect();const cur=cursors[i],fraction=clamp(elapsed/1.15,0,1),p=i===step&&playing&&!paused?fraction:1;cur.style.left=clamp(lerp(rect.width*.48,r.left-rect.left+12,p),3,rect.width-90)+"px";cur.style.top=clamp(lerp(rect.height*.2,r.top-rect.top+8,p),3,rect.height-26)+"px";cur.style.opacity=i<=step&&step<4?"1":".22";});}
    function advance(){step=Math.min(step+1,4);elapsed=0;if(step===4){playing=false;say("Illustrative workflow complete. No agent executed.");}else say("Completed "+step+" of 4 illustrative stages.");render();}
    button("Play sequence",()=>{if(paused){advance();return;}if(step===4){step=0;elapsed=0;}playing=true;activeRender?.();say("Scripted animation playing; no live execution.");});button("Step",()=>{playing=false;advance();});button("Reset",()=>{step=0;elapsed=0;playing=false;render();say("Scripted workflow reset.");});
    frameLoop(dt=>{if(playing&&dt){elapsed+=dt;if(elapsed>=1.15)advance();}render();return playing;});say("A scripted visual story of a workflow, not a live agent system.");
  }
  const studies={
    liquid:["Liquid cursor reveal","Reveal the logical network underneath a schematic smart home.","An advected pointer-trail alpha mask over two Canvas 2D scenes; a lightweight approximation of GPU fluid simulation.","Public IoT architecture illustrations and before/after views.",liquid],
    flythrough:["3D page flythrough","Travel from physical devices to confidence-aware model evaluation.","CSS perspective, depth-layered HTML and user-controlled camera progress; no experimental browser API.","An optional, conceptual tour of the IoT research pipeline.",flythrough],
    momentum:["Object click momentum","Give protocol objects physical momentum with an impulse.","Canvas circles with collision resolution, impulse and damping; simplified rather than a full 3D rigid-body engine.","Explain interaction and protocol diversity on a portfolio or product page.",momentum],
    particles:["Particle disintegration","Disperse and reassemble a synthetic network cloud.","A bounded 1,600-point particle system with spring return, repulsion and damping.","Explain representations without inventing measured embeddings or exposing research data.",particles],
    genie:["Genie scroll","Browse published project links with scroll-velocity deformation.","Native local scrolling with velocity-driven CSS scale, skew and spring-like decay.","Portfolio and publication archives, without affecting page scrolling.",genie],
    flip:["3D product flip","Rotate a conceptual wireless board and change its identity.","CSS 3D transforms with two material faces; no hardware model assets required.","A device catalogue or a future genuine GLB-based hardware viewer.",flip],
    tunnel:["Hyperspace tunnel","Move through the portfolio's project archive in perspective.","Canvas perspective projection of receding polygon rings with explicit navigation.","Optional immersive archive; ordinary project links remain available.",tunnel],
    clip:["Clip-path reveal","Expand an evidence illustration from a narrow window.","CSS clip-path inset, continuously adjustable with a slider; static reduced-motion alternative.","Research photographs, architecture galleries and product finish comparisons.",clip],
    carousel:["Cylinder carousel","Rotate published projects around a tilted 3D cylinder.","CSS 3D perspective and equally spaced cards; accessible navigation and swipe.","Project and dataset browsing, while retaining ordinary text links.",carousel],
    agents:["Agentic build","Watch a scripted set of cursors assemble a research workflow.","Explicit four-stage animation with a play, step and reset control; no backend.","An honest explanation of multi-agent research and verification workflows.",agents]
  };
  function mount(id){if(!studies[id])id="liquid";if(id===current)return;reset();current=id;const [title,desc,tech,use,start]=studies[id];const index=Object.keys(studies).indexOf(id);document.getElementById("ix-number").textContent="Study "+String(index+1).padStart(2,"0")+" / 10";document.getElementById("ix-title").textContent=title;document.getElementById("ix-description").textContent=desc;document.getElementById("ix-technique").textContent=tech;document.getElementById("ix-use").textContent=use;links.forEach(a=>{if(a.dataset.ix===id){a.setAttribute("aria-current","true");const rail=a.closest("ol");if(rail&&rail.scrollWidth>rail.clientWidth){const ar=a.getBoundingClientRect(),rr=rail.getBoundingClientRect();if(ar.left<rr.left||ar.right>rr.right)rail.scrollLeft+=ar.left-rr.left;}}else a.removeAttribute("aria-current");});try{start();}catch(e){reset();stage.append(el("div","ix-fallback","This experiment is unavailable in your browser. Choose another study."));console.error("Interaction study:",e);}syncMotion();}
  function fromHash(){mount(location.hash.slice(1));}
  links.forEach(a=>a.addEventListener("click",e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();history.pushState(null,"",a.hash);mount(a.dataset.ix);}));
  window.addEventListener("hashchange",fromHash);window.addEventListener("popstate",fromHash);fromHash();
})();
