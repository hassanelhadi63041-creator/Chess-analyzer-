const ENGINE='https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
const $=id=>document.getElementById(id);
const T={brilliant:['رائعة جدًا','!!','#1baca6'],great:['عظيمة','!','#5c8bb0'],best:['الأفضل','★','#81b64c'],excellent:['ممتازة','👍','#96bc4b'],good:['جيدة','✓','#77915f'],book:['افتتاحية','📖','#a88865'],inaccuracy:['غير دقيقة','?!','#d9a520'],mistake:['خطأ','?','#e6802e'],blunder:['خطأ فادح','??','#ca3431'],miss:['فرصة ضائعة','✗','#e0605c']};
const BOOK=['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7','e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6','e4 e5 Nf3 Nc6 d4 exd4 Nxd4','e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6','e4 c5 Nf3 Nc6 d4 cxd4 Nxd4','e4 c5 Nc3 Nc6','e4 e6 d4 d5 Nc3 Nf6','e4 c6 d4 d5 Nc3 dxe4 Nxe4','e4 d5 exd5 Qxd5 Nc3 Qa5','d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7','d4 d5 c4 c6 Nf3 Nf6 Nc3','d4 Nf6 c4 g6 Nc3 Bg7 e4 d6','d4 Nf6 c4 e6 Nc3 Bb4','d4 d5 Bf4 Nf6 e3','c4 e5 Nc3 Nf6','Nf3 d5 g3 Nf6'];
const VAL={p:1,n:3,b:3,r:5,q:9,k:99};
let fens=[new Chess().fen()],moves=[],evals=[],tags=[],cur=0,flip=false,run=0,worker;

function parse(text){
  const head={};
  text=text.replace(/^\uFEFF/,'').replace(/\[\s*(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]/g,(_,k,v)=>(head[k]=v,' '));
  text=text.replace(/\{[^}]*\}/g,' ').replace(/;.*$/gm,' ').replace(/\$\d+/g,' ');
  let prev;do{prev=text;text=text.replace(/\([^()]*\)/g,' ')}while(prev!==text);
  const g=head.FEN?new Chess(head.FEN):new Chess(),f=[g.fen()],m=[];
  for(let t of text.replace(/\d+\.+/g,' ').split(/\s+/)){
    if(!t||/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))continue;
    t=t.replace(/[!?]+$/,'').replace(/^0-0-0/,'O-O-O').replace(/^0-0/,'O-O');
    const r=g.move(t,{sloppy:true});
    if(!r)throw new Error('تعذرت قراءة النقلة: '+t);
    m.push(r);f.push(g.fen());
  }
  if(!m.length)throw new Error('لم أجد أي نقلات في النص.');
  return{head,f,m};
}

const SF18='stockfish-18-lite-single';
let engineName='';
function ready(w){return new Promise((res,rej)=>{
  const t=setTimeout(rej,30000);
  w.onerror=()=>{clearTimeout(t);rej()};
  w.onmessage=e=>{if(String(e.data)==='uciok'){clearTimeout(t);res(w)}};
  w.postMessage('uci');
})}
async function engine(){
  if(worker)return worker;
  let w;
  try{
    for(const ext of ['.js','.wasm'])if(!(await fetch(SF18+ext)).ok)throw 0;
    w=new Worker(SF18+'.js');await ready(w);engineName='Stockfish 18';
  }catch{
    if(w)w.terminate();
    const src=await(await fetch(ENGINE)).text();
    w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));
    await ready(w);engineName='Stockfish 10 (لم يعمل Stockfish 18)';
  }
  return worker=w;
}
function search(fen,depth){
  const g=new Chess(fen),white=g.turn()==='w';
  if(g.game_over())return Promise.resolve({cp:g.in_checkmate()?(white?-10000:10000):0});
  return new Promise(res=>{
    const lines={};
    worker.onmessage=e=>{
      const s=String(e.data);
      let x=s.match(/multipv (\d) score (cp|mate) (-?\d+)/);
      if(x)lines[x[1]]=x[2]==='cp'?+x[3]:Math.sign(+x[3]||-1)*10000;
      if(s.startsWith('bestmove')){
        const k=white?1:-1;
        res({cp:k*lines[1],cp2:2 in lines?k*lines[2]:null,best:s.split(' ')[1]});
      }
    };
    worker.postMessage('position fen '+fen);
    worker.postMessage('go depth '+depth);
  });
}
const win=cp=>100/(1+Math.exp(-0.00368208*cp));
function classify(i){
  const m=moves[i],a=evals[i],b=evals[i+1],s=m.color==='w'?1:-1;
  const before=win(s*a.cp),after=win(s*b.cp),loss=Math.max(0,before-after);
  const san=moves.slice(0,i+1).map(x=>x.san).join(' ')+' ';
  const best=a.best===m.from+m.to+(m.promotion||'');
  let c;
  if(fens[0]===new Chess().fen()&&BOOK.some(l=>(l+' ').startsWith(san)))c='book';
  else if(best||loss<2){
    const g=new Chess(fens[i+1]);
    const takers=g.moves({verbose:true}).filter(x=>x.to===m.to);
    const hangs=takers.some(x=>VAL[x.piece]<VAL[m.piece]);
    const sac=m.piece!=='p'&&hangs&&VAL[m.piece]-(VAL[m.captured]||0)>=2;
    if(sac&&after>=45&&before<95)c='brilliant';
    else if(best&&a.cp2!=null&&before-win(s*a.cp2)>=12&&!(i&&moves[i-1].captured&&moves[i-1].to===m.to))c='great';
    else c=best?'best':'excellent';
  }else{
    const chance=i&&tags[i-1]&&tags[i-1].loss>=10;
    if(chance&&loss>=10&&after>=40)c='miss';
    else c=loss<2?'excellent':loss<5?'good':loss<10?'inaccuracy':loss<20?'mistake':'blunder';
  }
  return{c,loss,acc:Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*loss)-3.1669))};
}

async function analyze(depth){
  const id=++run;
  try{
    const p=parse($('pgn').value);
    fens=p.f;moves=p.m;evals=[];tags=[];cur=0;
    $('top').textContent=(p.head.Black||'الأسود')+' '+(p.head.BlackElo||'');
    $('bottom').textContent=(p.head.White||'الأبيض')+' '+(p.head.WhiteElo||'');
    draw();$('status').textContent='جارٍ تحميل المحرك…';
    if(worker){worker.terminate();worker=null}
    await engine();
    if(id!==run)return;
    worker.postMessage('setoption name MultiPV value 2');
    for(let i=0;i<fens.length;i++){
      const r=await search(fens[i],depth);
      if(id!==run)return;
      evals[i]=r;
      if(i)tags[i-1]=classify(i-1);
      $('status').textContent=`${engineName}: تم تحليل ${i+1} من ${fens.length} موقفًا`;
      draw();
    }
    $('status').textContent='اكتمل التحليل بمحرك '+engineName;
  }catch(e){
    $('status').textContent=e.message.startsWith('تعذرت')||e.message.startsWith('لم أجد')?e.message:'تعذر تشغيل المحرك. تأكد من الاتصال عند أول استعمال ومن فتح التطبيق عبر خادم.';
  }
}

const chip=(k,cls='tag')=>`<span class="${cls}" style="background:${T[k][2]}" title="${T[k][0]}">${T[k][1]}</span>`;
function xy(sq){let x=sq.charCodeAt(0)-97,y=8-sq[1];if(flip){x=7-x;y=7-y}return[x*12.5+6.25,y*12.5+6.25]}
function draw(){
  const g=new Chess(fens[cur]),m=moves[cur-1],tag=tags[cur-1],ev=evals[cur];
  const glyph={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'},hollow={k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'};
  const style=$('pieces').value;$('board').className=style;
  let h='';
  for(let i=0;i<64;i++){
    const j=flip?63-i:i,f=j%8,r=8-Math.floor(j/8),sq='abcdefgh'[f]+r,p=g.get(sq);
    let c='';
    if(p){
      const ch=style==='letters'?p.type.toUpperCase():(style==='outline'&&p.color==='w'?hollow:glyph)[p.type]+'\uFE0E';
      c=`<span class="pc ${p.color}">${ch}</span>`;
    }
    if(tag&&m.to===sq)c+=chip(tag.c,'badge');
    h+=`<div class="sq${(f+r)%2?' d':''}${m&&(m.from===sq||m.to===sq)?' last':''}">${c}</div>`;
  }
  if(ev&&ev.best){
    const [x1,y1]=xy(ev.best.slice(0,2)),[x2,y2]=xy(ev.best.slice(2,4));
    h+=`<svg class="arrow" viewBox="0 0 100 100"><defs><marker id="h" viewBox="0 0 4 4" refX="2" refY="2" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L4 2L0 4z" fill="#e3b04b"/></marker></defs><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e3b04b" stroke-width="2" opacity=".85" marker-end="url(#h)"/></svg>`;
  }
  $('board').innerHTML=h;
  const pct=ev?win(ev.cp):50;
  $('fill').style.height=pct+'%';$('bar').style.transform=flip?'scaleY(-1)':'';
  let info=ev?'التقييم: '+(Math.abs(ev.cp)>=10000?'كش مات '+(ev.cp>0?'للأبيض':'للأسود'):`<bdi dir="ltr">${(ev.cp/100).toFixed(2)}</bdi>`):'';
  if(tag){
    const b=evals[cur-1].best;let bs='';
    if(b){const x=new Chess(fens[cur-1]).move({from:b.slice(0,2),to:b.slice(2,4),promotion:b[4]});bs=x?x.san:''}
    info+=`<br>${chip(tag.c)} <bdi>${m.san}</bdi> ${T[tag.c][0]}${bs&&bs!==m.san?` | الأفضل كان <bdi>${bs}</bdi>`:''}`;
  }
  $('info').innerHTML=info;
  const n=Math.max(1,fens.length-1);
  $('graph').innerHTML=`<line x1="0" x2="100" y1="50" y2="50" stroke="#48606f" vector-effect="non-scaling-stroke"/><polyline fill="none" stroke="#e3b04b" stroke-width="2" vector-effect="non-scaling-stroke" points="${evals.map((e,i)=>i/n*100+','+(100-win(e.cp))).join(' ')}"/><line x1="${cur/n*100}" x2="${cur/n*100}" y1="0" y2="100" stroke="#fff" vector-effect="non-scaling-stroke"/>`;
  $('moves').innerHTML=moves.map((x,i)=>(x.color==='w'||!i?`<span>${+fens[i].split(' ')[5]}.</span>`+(x.color==='b'?'<span></span>':''):'')+`<button data-i="${i+1}" class="${cur===i+1?'on':''}">${tags[i]?chip(tags[i].c):''}${x.san}</button>`).join('');
  const on=$('moves').querySelector('.on');if(on)$('moves').scrollTop=on.offsetTop-$('moves').offsetTop-100;
  summary();
}
function summary(){
  if(!tags.length){$('summary').innerHTML='';return}
  const side=c=>tags.filter((t,i)=>moves[i].color===c);
  const acc=l=>l.length?(l.reduce((s,t)=>s+t.acc,0)/l.length).toFixed(1)+'%':'-';
  const w=side('w'),b=side('b');
  $('summary').innerHTML=`<table><tr><th></th><th>الأبيض</th><th>الأسود</th></tr><tr><th>الدقة</th><td>${acc(w)}</td><td>${acc(b)}</td></tr>`+Object.keys(T).map(k=>`<tr><td>${chip(k)} ${T[k][0]}</td><td>${w.filter(t=>t.c===k).length}</td><td>${b.filter(t=>t.c===k).length}</td></tr>`).join('')+'</table>';
}
function go(i){cur=Math.max(0,Math.min(moves.length,i));draw()}
$('first').onclick=()=>go(0);$('prev').onclick=()=>go(cur-1);$('next').onclick=()=>go(cur+1);$('end').onclick=()=>go(moves.length);
$('flip').onclick=()=>{flip=!flip;const t=$('top').textContent;$('top').textContent=$('bottom').textContent;$('bottom').textContent=t;draw()};
$('moves').onclick=e=>{const b=e.target.closest('button');if(b)go(+b.dataset.i)};
$('graph').onclick=e=>{const r=$('graph').getBoundingClientRect();go(Math.round((e.clientX-r.left)/r.width*moves.length))};
document.onkeydown=e=>{if(e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT')return;if(e.key==='ArrowLeft')go(cur-1);if(e.key==='ArrowRight')go(cur+1)};
$('quick').onclick=()=>analyze(12);$('deep').onclick=()=>analyze(18);
function prefs(){
  const [l,d]=$('theme').value.split(',');
  document.documentElement.style.setProperty('--l',l);document.documentElement.style.setProperty('--d',d);
  try{localStorage.setItem('ca',JSON.stringify([$('theme').value,$('pieces').value]))}catch{}
  draw();
}
try{const s=JSON.parse(localStorage.getItem('ca'));if(s){$('theme').value=s[0];$('pieces').value=s[1]}}catch{}
$('theme').onchange=$('pieces').onchange=prefs;prefs();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
