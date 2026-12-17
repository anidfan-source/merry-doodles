import * as Y from 'https://esm.sh/yjs@13.6.20';
import { WebrtcProvider } from 'https://esm.sh/y-webrtc@10.3.0?deps=yjs@13.6.20';

const params = new URLSearchParams(location.search);
let room = params.get('room');
if (!room) {
  room = crypto.randomUUID().slice(0, 8);
  params.set('room', room);
  history.replaceState({}, '', `${location.pathname}?${params}`);
}

const doc = new Y.Doc();
const cards = doc.getMap('cards');
const game = doc.getMap('game');
const provider = new WebrtcProvider(`merry-doodles-${room}`, doc, {
  signaling: ['wss://signaling.yjs.dev', 'wss://y-webrtc-signaling-eu.herokuapp.com']
});
const awareness = provider.awareness;
const palette = ['#c84236','#e4a833','#5c78b8','#6d8d57','#9b6bb3'];
const guest = `Elf ${Math.floor(100 + Math.random() * 900)}`;
const user = { name: guest, color: palette[Math.floor(Math.random() * palette.length)] };
awareness.setLocalStateField('user', user);
awareness.setLocalStateField('ready', false);

const prompts = [
  'Santa stuck in a video call', 'A snowman working from home',
  'The office party on the moon', 'A reindeer with a new job',
  'The worst Christmas jumper ever', 'An elf delivering a presentation',
  'A gingerbread team meeting', 'The boss as a Christmas tree',
  'A festive invention nobody needs', 'Your team as holiday movie characters'
];
if (!game.has('round')) {
  game.set('round', 1); game.set('prompt', 'Ready for a merry challenge?'); game.set('endsAt', 0);
}

let ink = '#173f35';
let brush = 7;
let activeStroke = null;
const views = new Map();
const boards = document.querySelector('#boards');
const template = document.querySelector('#cardTemplate');

function createCard(title = 'Untitled card') {
  const id = crypto.randomUUID();
  const data = new Y.Map();
  data.set('title', title);
  data.set('strokes', new Y.Array());
  cards.set(id, data);
}

if (cards.size === 0) {
  doc.transact(() => {
    createCard('Christmas wishes');
    createCard('Cosy ideas');
  });
}

function drawStroke(ctx, stroke, width, height) {
  const pts = stroke.points;
  if (!pts?.length) return;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0] * width, pts[0][1] * height);
  if (pts.length === 1) ctx.lineTo(pts[0][0] * width + .1, pts[0][1] * height + .1);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1], curr = pts[i];
    const mx = (prev[0] + curr[0]) * width / 2;
    const my = (prev[1] + curr[1]) * height / 2;
    ctx.quadraticCurveTo(prev[0] * width, prev[1] * height, mx, my);
  }
  ctx.stroke();
}

function paint(id) {
  const view = views.get(id); if (!view) return;
  const { canvas, data, wrap, hint } = view;
  const rect = wrap.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,rect.width,rect.height);
  const strokes = data.get('strokes')?.toArray() || [];
  strokes.forEach(s => drawStroke(ctx, s, rect.width, rect.height));
  hint.hidden = strokes.length > 0;
}

function render() {
  const ids = new Set(cards.keys());
  for (const [id, view] of views) if (!ids.has(id)) { view.el.remove(); views.delete(id); }
  cards.forEach((data, id) => {
    if (views.has(id)) { const v=views.get(id); if(document.activeElement!==v.title) v.title.value=data.get('title'); paint(id); return; }
    const el = template.content.firstElementChild.cloneNode(true);
    const title = el.querySelector('.card-title');
    const canvas = el.querySelector('canvas');
    const wrap = el.querySelector('.canvas-wrap');
    const hint = el.querySelector('.empty-hint');
    title.value = data.get('title');
    el.style.setProperty('--tilt', `${(views.size % 2 ? 0.25 : -0.2)}deg`);
    const view = { el, title, canvas, wrap, hint, data };
    views.set(id, view); boards.append(el);

    title.addEventListener('change', () => data.set('title', title.value.trim() || 'Untitled card'));
    el.querySelector('.remove').addEventListener('click', () => { if (cards.size > 1) cards.delete(id); else showToast('Keep at least one card'); });
    el.querySelector('.clear').addEventListener('click', () => { const s=data.get('strokes'); if(s.length) s.delete(0,s.length); });
    el.querySelector('.undo').addEventListener('click', () => {
      const s=data.get('strokes'); const all=s.toArray();
      for(let i=all.length-1;i>=0;i--) if(all[i].author===doc.clientID){s.delete(i,1);break;}
    });
    const point = e => { const r=wrap.getBoundingClientRect(); return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]; };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); activeStroke={cardId:id,color:ink,size:brush,author:doc.clientID,points:[point(e)]}; awareness.setLocalStateField('cursor',{cardId:id,point:point(e)}); });
    canvas.addEventListener('pointermove', e => { const p=point(e); awareness.setLocalStateField('cursor',{cardId:id,point:p}); if(activeStroke?.cardId===id){activeStroke.points.push(p); paintPreview(view,activeStroke);} });
    const finish = () => { if(activeStroke?.cardId===id){data.get('strokes').push([activeStroke]); activeStroke=null;} };
    canvas.addEventListener('pointerup', finish); canvas.addEventListener('pointercancel', finish);
    canvas.addEventListener('pointerleave', () => awareness.setLocalStateField('cursor',null));
    paint(id);
  });
}

function paintPreview(view, stroke){ paint([...views].find(([,v])=>v===view)?.[0]); const r=view.wrap.getBoundingClientRect(); const ctx=view.canvas.getContext('2d'); const dpr=Math.min(devicePixelRatio||1,2);ctx.setTransform(dpr,0,0,dpr,0,0);drawStroke(ctx,stroke,r.width,r.height); }

function renderPresence() {
  const states = [...awareness.getStates().values()];
  const root = document.querySelector('#presence'); root.innerHTML='';
  states.slice(0,4).forEach((s,i)=>{const a=document.createElement('span');a.className='avatar';a.style.background=s.user?.color||palette[i%palette.length];a.textContent=(s.user?.name||'?').split(' ').map(x=>x[0]).join('');a.title=s.user?.name||'Guest';root.append(a)});
  const count=document.createElement('span');count.className='presence-count';count.textContent=`${states.length} here`;root.append(count);
  const readyCount=states.filter(s=>s.ready).length;
  document.querySelector('#gameNote').textContent=`${readyCount} of ${states.length} teammate${states.length===1?'':'s'} ready · anyone can start the next round`;
  document.querySelectorAll('.remote-cursors').forEach(x=>x.innerHTML='');
  awareness.getStates().forEach((s,clientId)=>{if(clientId===doc.clientID||!s.cursor||!s.user)return;const v=views.get(s.cursor.cardId);if(!v)return;const c=document.createElement('span');c.className='cursor';c.textContent=s.user.name;c.style.background=s.user.color;c.style.color=s.user.color;c.style.left=`${s.cursor.point[0]*100}%`;c.style.top=`${s.cursor.point[1]*100}%`;const label=document.createElement('span');label.textContent=s.user.name;label.style.color='#fff';c.textContent='';c.append(label);v.el.querySelector('.remote-cursors').append(c)});
}

function renderGame(){
  document.querySelector('#roundNumber').textContent=game.get('round')||1;
  document.querySelector('#gamePrompt').textContent=game.get('prompt')||'Ready for a merry challenge?';
}

function tickTimer(){
  const left=Math.max(0,Math.ceil(((game.get('endsAt')||0)-Date.now())/1000));
  const min=String(Math.floor(left/60)).padStart(2,'0'), sec=String(left%60).padStart(2,'0');
  const timer=document.querySelector('#timer'); timer.textContent=`${min}:${sec}`; timer.classList.toggle('urgent',left>0&&left<=10);
  document.querySelector('#roundButton').textContent=left>0?'New prompt':'Start round';
}

game.observe(()=>{renderGame();tickTimer()});
document.querySelector('#readyButton').addEventListener('click',e=>{
  const next=!awareness.getLocalState()?.ready; awareness.setLocalStateField('ready',next);
  e.currentTarget.classList.toggle('active',next); e.currentTarget.textContent=next?'Ready!':"I'm ready";
});
document.querySelector('#roundButton').addEventListener('click',()=>{
  doc.transact(()=>{
    game.set('round',(game.get('round')||0)+1);
    let next=prompts[Math.floor(Math.random()*prompts.length)];
    if(next===game.get('prompt')) next=prompts[(prompts.indexOf(next)+1)%prompts.length];
    game.set('prompt',next); game.set('endsAt',Date.now()+60000);
  });
  awareness.setLocalStateField('ready',false);
  const b=document.querySelector('#readyButton'); b.classList.remove('active'); b.textContent="I'm ready";
});

cards.observeDeep(render);
awareness.on('change', renderPresence);
window.addEventListener('resize', () => views.forEach((_,id)=>paint(id)));
document.querySelectorAll('.swatch').forEach(b=>b.addEventListener('click',()=>{document.querySelector('.swatch.active')?.classList.remove('active');b.classList.add('active');ink=b.dataset.color}));
document.querySelectorAll('.size-button').forEach(b=>b.addEventListener('click',()=>{document.querySelector('.size-button.active')?.classList.remove('active');b.classList.add('active');brush=+b.dataset.size}));
document.querySelector('#addCard').addEventListener('click',()=>createCard(`New idea ${cards.size+1}`));
document.querySelector('#shareButton').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);showToast('Room link copied!')}catch{showToast('Copy the link from your address bar')}});
function showToast(msg){const t=document.querySelector('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>t.classList.remove('show'),2200)}
render(); renderPresence(); renderGame(); tickTimer(); setInterval(tickTimer,250);

