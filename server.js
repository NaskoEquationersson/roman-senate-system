// YEALMUN'26 Roman Senate — zero-dependency Node server. Run: node server.js
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const PORT=process.env.PORT||3000,DB=path.join(__dirname,'data.json'),rnd=n=>crypto.randomBytes(n).toString('hex');
const STATS=['Corruption','Legitimacy','Order','Popularity','Influence','Wealth','Military Support','Religious Favor','Family Standing','Senate Respect'];
const FAC=['Optimates','Populares','Neutral'];
const MO=['Ianuarius','Februarius','Martius','Aprilis','Maius','Iunius','Quintilis','Sextilis','September','October','November','December'],ML=[31,28,31,30,31,30,31,31,30,31,30,31];
const KEY={'Gaius Julius Caesar':{Popularity:90,'Military Support':98,Influence:90,Legitimacy:30,Wealth:85,Order:60,Corruption:55},
 'Gnaeus Pompeius Magnus':{'Military Support':92,Influence:92,Popularity:80,Legitimacy:75,Wealth:85},
 'Marcus Porcius Cato':{Corruption:2,Legitimacy:95,'Religious Favor':80,'Senate Respect':95,Popularity:45,Wealth:40},
 'Marcus Tullius Cicero':{Influence:85,'Senate Respect':88,'Military Support':10,Corruption:25,Popularity:70}};
function seed(c){const o={};STATS.forEach((s,i)=>{let v=35+((c.id*2654435761+i*40503)>>>0)%31;
  if(c.faction==='Optimates'&&['Family Standing','Senate Respect'].includes(s))v+=8;
  if(c.faction==='Populares'&&['Popularity','Military Support'].includes(s))v+=8;
  if(c.faction==='Neutral'&&['Legitimacy','Order'].includes(s))v+=8;o[s]=Math.min(100,v)});
  return Object.assign(o,KEY[c.name]||{})}
function parseChars(){
  const t=fs.readFileSync(path.join(__dirname,'chars.md'),'utf8').replace(/\u200b/g,'');
  return t.split('\n').map(l=>l.match(/^\s*(\d+)\s*\)\s*(.+?):\s*(Optimates|Populares|Neutral)\.\s*(.*)$/)).filter(Boolean)
    .map(m=>({id:+m[1],name:m[2].trim(),faction:m[3],bio:m[4].trim(),title:'Senator',img:'',token:rnd(3).toUpperCase()}))
    .map(c=>({...c,stats:seed(c)}));
}
let db,timer;
if(fs.existsSync(DB)) db=JSON.parse(fs.readFileSync(DB,'utf8'));
else{
  db={admin:process.env.ADMIN_PASS||rnd(3).toUpperCase(),title:"YEALMUN'26 — The Roman Senate",clock:'Kalendae Ianuariae, 49 BC',
    atlas:'https://histoatlas.org',seq:0,chars:parseChars(),feed:[],msgs:[],motions:[],sess:{}};
  save(true);
}
function migrate(){db.accepting??=true;db.session??={id:1,name:'Session I',t:Date.now(),roll:{}};db.sessions??=[];
db.msgs.forEach(m=>m.at??=m.t);
db.motions.forEach(m=>{m.status??=m.open?'floor':'closed';m.open=m.status==='floor';m.queue??=[];m.log??=[];m.by??='admin';m.sess??=db.session.id;m.total??=0;m.per??=0});
}
migrate();
function save(now){clearTimeout(timer);const w=()=>{fs.writeFileSync(DB+'.tmp',JSON.stringify(db,null,1));fs.renameSync(DB+'.tmp',DB)};now?w():timer=setTimeout(w,300)}
const BK=path.join(__dirname,'backups');
function backup(){try{fs.mkdirSync(BK,{recursive:true});fs.writeFileSync(path.join(BK,'data-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'),JSON.stringify(db));
  fs.readdirSync(BK).sort().slice(0,-60).forEach(x=>fs.unlinkSync(path.join(BK,x)))}catch(e){console.error('backup failed:',e.message)}}
backup();setInterval(backup,36e5);
const cl=new Set(),bcast=()=>cl.forEach(r=>r.write('data: 1\n\n'));
setInterval(()=>cl.forEach(r=>r.write(': ping\n\n')),25000);

function view(role){
  const a=role==='admin',me=a?null:db.chars.find(c=>c.id===role),now=Date.now();
  const mine=x=>a||x.to==='all'||(Array.isArray(x.to)&&x.to.includes(role));
  return{role,now,me,title:db.title,clock:db.clock,atlas:db.atlas,statNames:STATS,accepting:db.accepting,session:db.session,
    chars:db.chars.map(c=>a?c:{id:c.id,name:c.name,faction:c.faction,title:c.title,img:c.img,bio:c.bio}),
    feed:db.feed.filter(mine).slice(-200).reverse(),
    msgs:db.msgs.filter(m=>a||m.from===role||(mine(m)&&m.at<=now)).slice(-400),
    motions:db.motions.filter(m=>a||['floor','closed'].includes(m.status)||m.by===role),
    ...(a?{admin:db.admin}:{})};
}
const post=(o)=>db.feed.push({id:++db.seq,t:Date.now(),to:'all',urgent:false,...o});
const exp=t=>(t==='all'||!t)?'all':[...new Set([].concat(t).flatMap(x=>String(x).startsWith('f:')?db.chars.filter(c=>c.faction===String(x).slice(2)).map(c=>c.id):[x==='admin'?'admin':+x]))];
const mk=(b,by,st)=>({id:++db.seq,t:Date.now(),by,title:String(b.title||'Motion').slice(0,160),text:String(b.text||'').slice(0,3000),total:Math.max(0,Math.round(+b.total*60))||0,per:Math.max(0,+b.per|0),status:st,open:st==='floor',votes:{},queue:[],log:[],cur:null,clockStart:null,sess:db.session.id});
const setS=(m,s)=>{m.status=s;m.open=s==='floor'};
const fm=b=>db.motions.find(m=>m.id==b.id);
const cal=()=>db.cal||(db.cal={y:49,m:0,d:1}),lab=c=>`${c.d} ${MO[c.m]}, ${c.y} BC`;
const A={ // delegate actions
  msg(s,b){const t=Date.now(),d=Math.max(0,Math.min(600,+b.delay||0))*60000;
    db.msgs.push({id:++db.seq,t,at:t+d,from:s,to:exp(b.to),subj:String(b.subj||'').slice(0,120),body:String(b.body||'').slice(0,3000),urg:['cito','statim'].includes(b.urg)?b.urg:''})},
  propose(s,b){if(db.accepting&&s!=='admin')db.motions.push(mk(b,s,'pending'))},
  vote(s,b){const m=fm(b),r=db.session.roll[s];
    if(!m||m.status!=='floor'||s==='admin'||!['aye','nay','abs'].includes(b.v)||r==='a'||(r==='p'&&b.v!=='abs'))return;m.votes[s]=b.v},
  speak(s,b){const m=fm(b);if(m&&m.status==='floor'&&s!=='admin'&&['for','against'].includes(b.side)&&!m.queue.some(q=>q.id===s)&&!(m.cur&&m.cur.id===s))
    m.queue.push({id:s,side:b.side,t:Date.now(),ok:false})}
};
const ADM={ // admin-only actions
  char(b){const c=db.chars.find(c=>c.id==b.id);if(!c)return;
    for(const k of['name','title','img','bio','token'])if(b[k]!=null)c[k]=String(b[k]);
    if(FAC.includes(b.faction))c.faction=b.faction;
    if(b.stats)for(const k of STATS)if(b.stats[k]!=null)c.stats[k]=Math.max(0,Math.min(100,+b.stats[k]||0))},
  addChar(b){db.chars.push({id:Math.max(0,...db.chars.map(c=>c.id))+1,name:b.name||'New Senator',faction:FAC.includes(b.faction)?b.faction:'Neutral',
    bio:b.bio||'',title:b.title||'Senator',img:'',token:rnd(3).toUpperCase(),stats:Object.fromEntries(STATS.map(s=>[s,50]))})},
  delChar(b){db.chars=db.chars.filter(c=>c.id!=b.id)},
  newTokens(){db.chars.forEach(c=>c.token=rnd(3).toUpperCase());db.sess={}},
  reseed(){db.chars.forEach(c=>c.stats=seed(c))},
  clock(b){db.clock=String(b.clock||'').slice(0,80)},
  setDate(b){const c=cal();c.y=Math.max(1,+b.y||c.y);c.m=Math.max(0,Math.min(11,+b.m|0));c.d=Math.max(1,Math.min(ML[c.m],+b.d||1));db.clock=lab(c)},
  nudge(b){const c=cal();let n=Math.max(-4000,Math.min(4000,+b.days||0));
    while(n>0){if(++c.d>ML[c.m]){c.d=1;if(++c.m>11){c.m=0;c.y=Math.max(1,c.y-1)}}n--}
    while(n<0){if(--c.d<1){if(--c.m<0){c.m=11;c.y++}c.d=ML[c.m]}n++}
    db.clock=lab(c)},
  settings(b){if(b.title)db.title=b.title;if(b.atlas)db.atlas=b.atlas;if(b.admin)db.admin=b.admin},
  post(b){post({title:String(b.title||'Dispatch').slice(0,120),body:String(b.body||'').slice(0,3000),urgent:!!b.urgent,conf:!!b.conf,to:exp(b.to),kind:'news'})},
  delFeed(b){db.feed=db.feed.filter(f=>f.id!=b.id)},
  motion(b){const m=mk(b,'admin','floor');db.motions.push(m);post({title:'Motion laid before the Senate',body:m.title,kind:'vote'})},
  toggle(){db.accepting=!db.accepting;if(!db.accepting)db.motions.forEach(m=>{if(m.status==='pending')setS(m,'parked')})},
  toFloor(b){const m=fm(b);if(m&&['pending','parked'].includes(m.status)){setS(m,'floor');post({title:'Motion on the floor',body:m.title,kind:'vote'})}},
  reject(b){const m=fm(b);if(m)setS(m,'rejected')},
  okq(b){const m=fm(b),i=m?m.queue.findIndex(q=>q.id==b.who):-1;if(i>=0){const[q]=m.queue.splice(i,1);q.ok=true;m.queue.push(q)}},
  rmq(b){const m=fm(b);if(m)m.queue=m.queue.filter(q=>q.id!=b.who)},
  next(b){const m=fm(b);if(!m)return;const i=m.queue.findIndex(q=>q.ok);if(i<0){m.cur=null;return}
    const[q]=m.queue.splice(i,1);m.cur={id:q.id,side:q.side,since:Date.now()};m.log.push({id:q.id,side:q.side})},
  endSp(b){const m=fm(b);if(m)m.cur=null},
  mclock(b){const m=fm(b);if(m)m.clockStart=b.stop?null:Date.now()},
  close(b){const m=fm(b);if(!m||m.status!=='floor')return;
    const by=v=>Object.entries(m.votes).filter(([,x])=>x===v).map(([id])=>(db.chars.find(c=>c.id==id)||{}).name).filter(Boolean),
      r={aye:by('aye'),nay:by('nay'),abs:by('abs')},R=Object.values(db.session.roll),cn=k=>R.filter(x=>x===k).length;
    m.result={aye:r.aye.length,nay:r.nay.length,abs:r.abs.length,passed:r.aye.length>r.nay.length,names:r,closed:Date.now(),roll:{pv:cn('pv'),p:cn('p'),a:cn('a')}};
    setS(m,'closed');m.cur=null;m.clockStart=null;
    post({title:(m.result.passed?'Lex passed: ':'Rogatio rejected: ')+m.title,body:`Ayes ${m.result.aye}, Nays ${m.result.nay}, Abstentions ${m.result.abs}.`,kind:'vote',urgent:!!b.urgent})},
  roll(b){if(['p','pv','a'].includes(b.v))db.session.roll[b.who]=b.v},
  rollAll(b){if(['p','pv','a'].includes(b.v))db.chars.forEach(c=>db.session.roll[c.id]=b.v)},
  newSession(b){db.sessions.push({...db.session,ended:Date.now()});const id=db.session.id+1;
    db.session={id,name:String(b.name||'Session '+id).slice(0,60),t:Date.now(),roll:{}};db.accepting=true},
  resetAll(){backup();db.feed=[];db.msgs=[];db.motions=[]},
  purge(b){backup();({msgs:()=>db.msgs=[],feed:()=>db.feed=[],closed:()=>db.motions=db.motions.filter(m=>['floor','pending','parked'].includes(m.status)),archive:()=>db.sessions=[]})[b.what]?.()},
  delMotion(b){backup();db.motions=db.motions.filter(m=>m.id!=b.id)},
  delMsgs(b){const ids=[].concat(b.ids||[]);db.msgs=db.msgs.filter(m=>!ids.includes(m.id))}
};
function report(){
  const f=t=>new Date(t).toLocaleString('en-GB'),n=id=>id==='admin'?'Magister Simulationis':(db.chars.find(c=>c.id==id)||{name:'?'}).name,s=db.session,
    tg=t=>t==='all'?'The Senate':[].concat(t).map(n).join(', '),L=[`# ${db.title} — ${s.name}`,`In-simulation date: ${db.clock}`,`Session started ${f(s.t)}; exported ${f(Date.now())}`,'','## Roll call'];
  for(const[k,l]of[['pv','Present and voting'],['p','Present'],['a','Absent']])L.push(`- ${l}: ${db.chars.filter(c=>s.roll[c.id]===k).map(c=>c.name).join(', ')||'—'}`);
  L.push(`- Not called: ${db.chars.filter(c=>!s.roll[c.id]).map(c=>c.name).join(', ')||'—'}`,'','## Motions');
  db.motions.filter(m=>m.sess===s.id).forEach(m=>{
    L.push(`### ${m.title}`,`Proposed by ${n(m.by)} at ${f(m.t)} — ${m.status}; total ${Math.round(m.total/60)} min, ${m.per}s per delegate`,m.text,'');
    if(m.log.length)L.push('Speakers in order: '+m.log.map(x=>`${n(x.id)} (${x.side})`).join(', '),'');
    const r=m.result;if(r)L.push(`Result: ${r.passed?'PASSED':'FAILED'} — Aye ${r.aye}, Nay ${r.nay}, Abstain ${r.abs}`,`Aye: ${r.names.aye.join(', ')||'—'}`,`Nay: ${r.names.nay.join(', ')||'—'}`,`Abstain: ${r.names.abs.join(', ')||'—'}`,'')});
  L.push('## Dispatches');db.msgs.filter(m=>m.t>=s.t).forEach(m=>L.push(`- [${f(m.t)}${m.at>m.t?', delivered '+f(m.at):''}] ${n(m.from)} → ${tg(m.to)}: ${m.subj?m.subj+' — ':''}${m.body}`));
  L.push('','## Acta Diurna');db.feed.filter(x=>x.t>=s.t).forEach(x=>L.push(`- [${f(x.t)}] ${x.conf?'(confidential to '+tg(x.to)+') ':''}${x.title}: ${x.body}`));
  return L.join('\n');
}
let last=Date.now();setInterval(()=>{const n=Date.now();if(db.msgs.some(m=>m.at>last&&m.at<=n))bcast();last=n},2000);
const body=(req,max=2e6)=>new Promise(r=>{let d='';req.on('data',c=>{d+=c;if(d.length>max)req.destroy()});req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({})}})});
const json=(res,o,c=200)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};

http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'),p=u.pathname;
  if(!p.startsWith('/api/')){ // static
    const f=path.join(__dirname,'public',p==='/'?'index.html':path.normalize(p).replace(/^(\.\.[\/\\])+/,''));
    return fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('Not found')}
      const ext=path.extname(f);res.writeHead(200,{'content-type':{'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'}[ext]||'application/octet-stream'});res.end(d)})
  }
  if(p==='/api/roster')return json(res,{title:db.title,chars:db.chars.map(c=>({id:c.id,name:c.name,faction:c.faction})).sort((a,b)=>a.name.localeCompare(b.name))});
  if(p==='/api/login'&&req.method==='POST'){
    const b=await body(req);let role=null;
    if(b.id==='admin'){if(String(b.token).trim()===db.admin)role='admin'}
    else{const c=db.chars.find(c=>c.id==b.id);if(c&&String(b.token).trim().toLowerCase()===c.token.toLowerCase())role=c.id}
    if(role===null)return json(res,{error:'The guards do not recognise you.'},403);
    const t=rnd(16);db.sess[t]=role;save();return json(res,{token:t,role});
  }
  const tok=req.headers['x-auth']||u.searchParams.get('a'),role=db.sess[tok];
  if(role===undefined)return json(res,{error:'auth'},401);
  if(p==='/api/events'){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache',connection:'keep-alive'});
    res.write('retry: 3000\n\n');cl.add(res);req.on('close',()=>cl.delete(res));return}
  if(p==='/api/state')return json(res,view(role));
  if(p==='/api/report'&&role==='admin'){res.writeHead(200,{'content-type':'text/markdown;charset=utf-8'});return res.end(report())}
  if(p==='/api/import'&&role==='admin'&&req.method==='POST'){const j=await body(req,5e7);
    if(!Array.isArray(j.chars)||!j.chars.length||!j.admin)return json(res,{error:'Not a valid export'},400);
    backup();j.sess={...(j.sess||{}),...db.sess};db=j;migrate();save(true);bcast();return json(res,{ok:1})}
  if(p==='/api/export'&&role==='admin'){res.writeHead(200,{'content-type':'application/json','content-disposition':'attachment; filename=senate-export.json'});return res.end(JSON.stringify(db,null,1))}
  if(p==='/api/act'&&req.method==='POST'){
    const b=await body(req);
    if(A[b.type])A[b.type](role,b);else if(role==='admin'&&ADM[b.type])ADM[b.type](b);else return json(res,{error:'forbidden'},403);
    save();bcast();return json(res,{ok:1});
  }
  json(res,{error:'nf'},404);
}).listen(PORT,'0.0.0.0',()=>{
  console.log(`\n  ${db.title}\n  Local:   http://localhost:${PORT}`);
  for(const l of Object.values(os.networkInterfaces()).flat())if(l.family==='IPv4'&&!l.internal)console.log(`  Network: http://${l.address}:${PORT}`);
  console.log(`\n  Admin password: ${db.admin}   (login as "Magister Simulationis")\n  Senator tokens: Admin panel > Characters\n`);
});
