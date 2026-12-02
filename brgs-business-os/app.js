(function(){'use strict';
const theme=document.createElement('link');theme.rel='stylesheet';theme.href='./ui-refresh.css';document.head.append(theme);
const brandDialog=document.createElement('dialog');brandDialog.id='brand360';brandDialog.setAttribute('aria-label','Márka 360 fokos adatlap');document.body.append(brandDialog);
const KEY='brgs-business-os-v1-device-data';
const sample=[];
const blank=()=>({brands:sample.map(b=>({...b})),contacts:[],deals:[],bookings:[],campaigns:[],assets:[],tasks:[],agencies:[],activities:[]});
let db;try{db=JSON.parse(localStorage.getItem(KEY))||blank()}catch{db=blank()}
// The public seed contains research targets only, never private CRM activity.
// Merge by brand name so existing notes, statuses and user-created brands survive.
async function loadBrandSeed(){
 try{
  const workspaceAtSeed=db;const response=await fetch('./brands-seed.json',{cache:'no-cache'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const seed=await response.json();if(db!==workspaceAtSeed)return;
  if(!Array.isArray(seed.brands)||seed.brands.length!==500)throw Error('Érvénytelen márka-adatbázis');
  // Remove untouched placeholder brands absent from the real 335-record source.
  const seedNames=new Set(seed.brands.map(b=>String(b.name).trim().toLocaleLowerCase('hu-HU')));
  db.brands=(db.brands||[]).filter(b=>seedNames.has(String(b.name||'').trim().toLocaleLowerCase('hu-HU'))||
    !sample.some(s=>s.name===b.name&&s.category===b.category&&s.status===b.status&&!b.idea&&!b.description&&!b.website&&!b.source));
  const existing=new Set((db.brands||[]).map(b=>String(b.name||'').trim().toLocaleLowerCase('hu-HU')));
  const additions=seed.brands.filter(b=>b.name&&!existing.has(String(b.name).trim().toLocaleLowerCase('hu-HU')));
  if(!additions.length){put();render();return;}
  const usedIds=new Set((db.brands||[]).map(b=>String(b.id)));
  let nextId=Math.max(0,...(db.brands||[]).map(b=>Number(b.id)||0))+1;
  db.brands=db.brands||[];
  for(const brand of additions){const record={...brand};if(usedIds.has(String(record.id))){while(usedIds.has(String(nextId)))nextId++;record.id=nextId++;}usedIds.add(String(record.id));db.brands.push(record);}
  put();render();
 }catch(error){console.warn('A márka-adatbázis betöltése nem sikerült:',error);}
}
const conf=window.BRGS_SUPABASE_CONFIG||{},cloudflareApi=String(window.BRGS_CLOUDFLARE_API||'').replace(/\/$/,''),isConfigured=Boolean(cloudflareApi||(conf.url&&conf.publishableKey));
let supa=null,cloudUser=null,dirty=false,saving=false,revision=0;
let cloudflareToken=sessionStorage.getItem('brgs-os-session')||'',cloudRevision=0;
if(!cloudflareApi&&conf.url&&conf.publishableKey&&window.supabase){supa=window.supabase.createClient(conf.url,conf.publishableKey,{auth:{detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});}
function cloudState(t){const n=document.getElementById('cloudStatus');if(n)n.textContent=t;}
async function cfRequest(path,options={}){
 const response=await fetch(cloudflareApi+path,{...options,headers:{'content-type':'application/json',...(cloudflareToken?{'authorization':'Bearer '+cloudflareToken}:{}),...options.headers}});
 const payload=await response.json().catch(()=>({error:'Érvénytelen szerverválasz'}));
 if(!response.ok){const error=new Error(payload.error||'Hálózati hiba');error.status=response.status;throw error;}
 return payload;
}
async function cfLoad(){
 const tokenAtLoad=cloudflareToken;const result=await cfRequest('/api/workspace');if(!tokenAtLoad||tokenAtLoad!==cloudflareToken)return;
 if(result.data){db=result.data;cloudRevision=result.revision;}
 else {
  // First login migrates existing device data to the new workspace without discarding it.
  let local=null;try{local=JSON.parse(localStorage.getItem(KEY)||'null');}catch{}
  db=local&&Array.isArray(local.brands)?local:blank();cloudRevision=0;
 }
 cloudUser={id:'brgs'};
 document.body.classList.remove('cloudlocked');document.body.classList.add('cloudmode');
 $('securityNotice').textContent='Privát CRM-mód: az adatok Cloudflare D1 adatbázisba kerülnek. A négyjegyű kezdeti PIN gyenge védelem; bizalmas adatokhoz cseréld erős hitelesítésre.';
 cloudState('Felhőhöz kapcsolódva');render();
 if(!result.data)put();
 await loadBrandSeed();
}
async function cfInit(){
 const field=$('authEmail'),label=document.querySelector('label[for="authEmail"]');
 field.type='password';field.placeholder='Belépési PIN';field.autocomplete='current-password';field.inputMode='numeric';
 label.textContent='Belépési PIN';$('sendMagic').textContent='Belépés';
 document.querySelector('#authGate h2').textContent='BRGS Business OS belépés';
 document.querySelector('#authGate p').textContent='A szinkronizált CRM-adatokhoz PIN szükséges. A kezdeti négyjegyű PIN csak átmeneti védelem.';
 $('sendMagic').onclick=async()=>{
  $('authMessage').textContent='Belépés…';
  try{const result=await cfRequest('/api/login',{method:'POST',body:JSON.stringify({pin:field.value})});cloudflareToken=result.token;sessionStorage.setItem('brgs-os-session',cloudflareToken);await cfLoad();}
  catch(error){$('authMessage').textContent=error.message;}
 };
 $('retryAuth').onclick=()=>location.reload();
 $('logoutBtn').onclick=()=>{sessionStorage.removeItem('brgs-os-session');cloudflareToken='';cloudUser=null;db=blank();document.body.classList.add('cloudlocked');document.body.classList.remove('cloudmode');};
 if(cloudflareToken){try{await cfLoad();}catch{sessionStorage.removeItem('brgs-os-session');cloudflareToken='';}}
}
async function syncCloud(){if(saving||!cloudUser||(!supa&&!cloudflareApi))return;saving=true;
  while(dirty&&cloudUser){dirty=false;const snapshot=JSON.parse(JSON.stringify(db)),version=revision;
    cloudState('Mentés folyamatban…');
    if(cloudflareApi){
      try{const saved=await cfRequest('/api/workspace',{method:'PUT',body:JSON.stringify({data:snapshot,revision:cloudRevision})});cloudRevision=saved.revision;if(version===revision)cloudState('Felhőben mentve');}
      catch(error){dirty=true;cloudState('Mentési hiba – exportálj mentést!');alert(error.status===409?'Másik eszköz is módosított. Exportálj JSON mentést, majd frissíts az ütközés feloldásához.':'Mentési hiba: '+error.message);break;}
      continue;
    }
    const {error}=await supa.from('brgs_workspace').upsert({user_id:cloudUser.id,payload:snapshot,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if(error){dirty=true;cloudState('Mentési hiba – exportálj mentést!');alert('Felhőmentési hiba: '+error.message+'\\nExportálj JSON biztonsági mentést.');break;}
    if(version===revision)cloudState('Felhőben mentve');}
  saving=false;
}
async function signInState(session){if(!supa||!session?.user){cloudUser=null;db=blank();document.body.classList.add('cloudlocked');document.body.classList.remove('cloudmode');cloudState('');return;}
 const user=session.user;document.body.classList.add('cloudlocked');cloudState('Adatok betöltése…');
 const {data,error}=await supa.from('brgs_workspace').select('payload').eq('user_id',user.id).maybeSingle();
 if(error){document.getElementById('authMessage').textContent='Hiba az adatok betöltésekor: '+error.message;return;}
 db=data?.payload&&typeof data.payload==='object'?data.payload:{brands:[],contacts:[],deals:[],bookings:[],campaigns:[],assets:[],agencies:[],tasks:[]};
 cloudUser=user;document.body.classList.add('cloudmode');document.body.classList.remove('cloudlocked');
 document.getElementById('securityNotice').textContent='Privát felhőmód: a CRM-adatok a saját Supabase-projektedben tárolódnak. A HTML és a klienskód továbbra is nyilvános. A biztonság alapja az Auth és az adatbázis RLS szabályai.';
 cloudState('Privát felhőmód · '+user.email);render();await loadBrandSeed();
}
async function initCloud(){
 if(cloudflareApi)return cfInit();
 if(!isConfigured){document.body.classList.remove('cloudlocked');document.getElementById('securityNotice').textContent='HELYI DEMÓ: nincs beállított Supabase projekt. Nincs bejelentkezés, titkosított felhőmentés vagy eszközök közötti szinkron. Bizalmas adatokhoz konfiguráld a privát módot.';return;}
 if(!supa){document.getElementById('authMessage').textContent='Nem sikerült betölteni a Supabase klienst. Ellenőrizd az internetkapcsolatot.';return;}
 document.getElementById('sendMagic').onclick=async()=>{const email=document.getElementById('authEmail').value.trim();if(!email)return;document.getElementById('authMessage').textContent='Küldés…';const redirect=location.origin+location.pathname;const {error}=await supa.auth.signInWithOtp({email,options:{emailRedirectTo:redirect,shouldCreateUser:false}});document.getElementById('authMessage').textContent=error?'Belépési hiba: '+error.message:'Nézd meg az e-mailjeidet. A belépési link erre az oldalra hoz vissza.';};
 document.getElementById('retryAuth').onclick=()=>location.reload();
 document.getElementById('logoutBtn').onclick=async()=>{await supa.auth.signOut();await signInState(null);};
 const {data,error}=await supa.auth.getSession();if(error){document.getElementById('authMessage').textContent=error.message;return;}
 await signInState(data.session);
 supa.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>{if((session?.user?.id||null)!==(cloudUser?.id||null))signInState(session);},0)});
}
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const snapshotKey=KEY+'-snapshots';
function saveLocalSnapshot(){try{const old=JSON.parse(localStorage.getItem(KEY)||'null');if(!old||!Array.isArray(old.brands))return;const now=Date.now();const list=JSON.parse(localStorage.getItem(snapshotKey)||'[]');if(list.length&&now-list[0].at<3600000)return;localStorage.setItem(snapshotKey,JSON.stringify([{at:now,data:old},...list].slice(0,3)));}catch(e){console.warn('Helyi mentési előzmény nem készült',e);}}
const put=()=>{if(isConfigured){if(!cloudUser){alert('Felhőmódban bejelentkezés szükséges.');return}revision++;dirty=true;void syncCloud();return}try{saveLocalSnapshot();localStorage.setItem(KEY,JSON.stringify(db))}catch(e){alert('A böngésző nem tudott menteni. Exportálj JSON-fájlt.')}};
const money=n=>new Intl.NumberFormat('hu-HU',{style:'currency',currency:'HUF',maximumFractionDigits:0}).format(Number(n)||0);
const extraModules=window.BRGS_MODULES||[];
const recordCollections=['contacts','deals','tasks','campaigns','activities',...extraModules.map(m=>m[0])];
function linkRecords(){const names=new Map((db.brands||[]).map(b=>[String(b.name).trim().toLocaleLowerCase('hu-HU'),b]));const ids=new Map((db.brands||[]).map(b=>[String(b.id),b]));for(const key of recordCollections)for(const row of db[key]||[]){if(!row.brand)continue;const match=ids.get(String(row.brandId))||names.get(String(row.brand).trim().toLocaleLowerCase('hu-HU'));if(match){row.brandId=String(match.id);row.brand=match.name;}}}

const tabs=[['dashboard','◈ Dashboard'],['brands','▦ Márkák 360°'],['contacts','◎ Döntéshozók'],['pipeline','▤ Pipeline'],['activity','◷ Kapcsolati napló'],['pitch','✧ AI Pitch Studio'],['booking','♫ Booking'],['campaigns','▥ Kampányok'],['finance','◉ Pénzügy'],['media','▧ Media Hub'],['global','◉ Global Explorer'],['agencies','◎ Ügynökségek'],['tasks','◷ Teendők'],['research','⌕ Research'],['settings','⚙ Beállítások'],...extraModules.map(([k,t,label])=>[k,'▧ '+label])];
const activitySection=document.createElement('section');activitySection.className='view';activitySection.id='activity';activitySection.innerHTML='<div class="sectionhead"><h2>Kapcsolati napló</h2><button class="btn primary" data-add="activities">+ Kapcsolatfelvétel</button></div><p>Minden megkeresés, válasz és egyeztetés rögzíthető. E-mailt ez a modul nem küld automatikusan.</p><div class="filter"><input id="activitySearch" placeholder="Márka vagy megjegyzés…" aria-label="Kapcsolati napló keresése"><select id="activityType" aria-label="Kapcsolatfelvétel típusa"><option value="">Minden típus</option><option>E-mail</option><option>Telefon</option><option>Találkozó</option><option>Közösségi média</option><option>Egyéb</option></select></div><div class="result-count" id="activityCount" role="status"></div><div class="panel" id="activityRows"></div>';
document.querySelector('#settings').before(activitySection);
document.querySelector('#activity .sectionhead').insertAdjacentHTML('beforeend','<button class="btn" id="activityCSV">↓ Napló CSV</button>');
for(const [key,title,label,fields] of extraModules){const section=document.createElement('section');section.className='view';section.id=key;section.innerHTML='<div class="sectionhead"><h2>'+esc(title)+'</h2><button class="btn primary" data-add="'+key+'">+ Új rekord</button><button class="btn" data-extra-export="'+key+'">CSV export</button></div><div class="grid" id="'+key+'Kpis"></div><div class="panel" id="'+key+'Rows"></div>';document.querySelector('#settings').before(section);}
const navGroups=[['Executive',['dashboard','tasks']],['Sales & CRM',['brands','contacts','pipeline','activity','pitch','sponsors','rates','global','agencies']],['Production',['productions','studio','equipment','events','booking']],['Content & Gastro',['content','recipes','media','campaigns','analytics']],['Finance & Business',['finance','controlling','merch','affiliate']],['Administration',['contracts','exclusivity','research','settings']]];
$('nav').innerHTML=navGroups.map(([name,keys])=>'<details class="nav-group" open><summary>'+esc(name)+'</summary>'+keys.map(k=>tabs.find(t=>t[0]===k)).filter(Boolean).map(x=>'<button data-tab="'+esc(x[0])+'">'+esc(x[1])+'</button>').join('')+'</details>').join('');
document.querySelector('#dashboard .grid').insertAdjacentHTML('beforebegin','<div class="quick-actions"><button class="btn primary" data-add="tasks">+ Új feladat</button><button class="btn" data-add="deals">+ Új ügylet</button><button class="btn" data-go="brands">Márkakereső</button></div>');
document.querySelector('#contacts .sectionhead').insertAdjacentHTML('beforeend','<button class="btn" id="contactsCSV">↓ Kontaktok CSV</button>');
document.querySelector('#pipeline .sectionhead').insertAdjacentHTML('beforeend','<button class="btn" id="dealsCSV">↓ Ügyletek CSV</button>');
document.querySelector('#tasks .sectionhead').insertAdjacentHTML('beforeend','<button class="btn" id="tasksICS">↓ Feladatnaptár</button>');
document.querySelector('#tasks .sectionhead').insertAdjacentHTML('afterend','<div class="filter"><input id="taskSearch" aria-label="Feladat keresése" placeholder="Feladat vagy márka keresése…"><select id="taskView" aria-label="Feladatok szűrése"><option value="open">Nyitott feladatok</option><option value="overdue">Lejárt</option><option value="today">Mai</option><option value="week">Következő 7 nap</option><option value="done">Elvégezve</option><option value="all">Összes</option></select></div><div class="result-count" id="taskCount" role="status"></div>');
document.querySelector('#copyPitch').insertAdjacentHTML('afterend','<button class="btn" id="logPitch">Ajánlattervezet naplózása</button>');
document.querySelector('#pipeline .grid').insertAdjacentHTML('afterend','<div class="sectionhead"><h2>Ügyletek · Kanban</h2><span class="hint">A státusz módosítása azonnal mentődik.</span></div><div class="kanban" id="kanban" aria-label="Értékesítési folyamat"></div>');
document.querySelector('#contacts p').insertAdjacentHTML('afterend','<div class="filter"><input id="contactFind" aria-label="Kapcsolat keresése" placeholder="Név, márka, szerepkör, e-mail…"><select id="contactVerified" aria-label="Ellenőrzöttség"><option value="">Minden kapcsolat</option><option value="Igazolt">Igazolt</option><option value="Kutatandó">Kutatandó</option></select></div><div class="result-count" id="contactCount" role="status"></div>');
$('priority').insertAdjacentHTML('afterend','<select id="brandStatus" aria-label="Márkastátusz"><option value="">Minden státusz</option></select><select id="brandSort" aria-label="Rendezés"><option value="priority">Prioritás szerint</option><option value="name">Név szerint</option><option value="region">Piac szerint</option></select>');
document.querySelector('#brands .filter').insertAdjacentHTML('afterend','<div class="result-count" id="brandCount" role="status"></div>');
function go(id){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===id));document.querySelectorAll('#nav button').forEach(v=>v.classList.toggle('on',v.dataset.tab===id));const t=tabs.find(x=>x[0]===id);$('title').innerHTML=esc(t?t[1].replace(/^[^ ]+ /,''):'Executive Dashboard')+'<i>.</i>';location.hash=id;render()}
function countStatus(s){return db.deals.filter(x=>x.status===s).length}
function kpi(l,n,detail){return '<div class="card"><label>'+esc(l)+'</label><strong>'+esc(n)+'</strong><span class="hint">'+esc(detail)+'</span></div>'}
function brandOptions(){return db.brands.map(b=>'<option value="'+esc(b.name)+'">'+esc(b.name)+'</option>').join('')}
function render(){db.brands=db.brands||[];db.contacts=db.contacts||[];db.deals=db.deals||[];db.bookings=db.bookings||[];db.campaigns=db.campaigns||[];db.assets=db.assets||[];db.agencies=db.agencies||[];db.tasks=db.tasks||[];db.activities=db.activities||[];
$('kpis').innerHTML=kpi('Célmárkák',db.brands.length,'HU + International')+kpi('A prioritás',db.brands.filter(x=>x.priority==='A').length,'Megkeresési fókusz')+kpi('Aktív ügyletek',db.deals.filter(x=>!['Lezárva','Elutasítva'].includes(x.status)).length,'Rögzített ügylet')+kpi('Ajánlati érték',money(db.deals.reduce((a,x)=>a+(+x.value||0),0)),'Nem realizált bevétel');
const stages=['Kutatás','Megkeresve','Tárgyalás','Ajánlat','Lezárva'],max=Math.max(1,...stages.map(countStatus));$('bars').innerHTML=stages.map(s=>'<div style="height:'+Math.max(4,100*countStatus(s)/max)+'%"><span>'+esc(s)+' ('+countStatus(s)+')</span></div>').join('');
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Budapest'});
const upcoming=[...db.tasks.filter(x=>x.due&&!['Kész','Elvégezve'].includes(x.status)).map(x=>({date:x.due,title:x.title||x.brand,source:'Feladat'})),...db.deals.filter(x=>x.nextDate&&!['Lezárva','Elutasítva'].includes(x.status)).map(x=>({date:x.nextDate,title:x.brand,source:'Ügylet'}))].sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(0,8);
$('next').innerHTML=upcoming.map(x=>'<div class="line"><span>'+esc(x.title)+' <small class="muted">· '+esc(x.source)+'</small></span><small class="'+(x.date<today?'task-overdue':x.date===today?'task-today':'muted')+'">'+esc(x.date)+(x.date<today?' · Lejárt':'')+'</small></div>').join('')||'<div class="empty">Nincs rögzített utánkövetési feladat.</div>';
$('topBrands').innerHTML=db.brands.filter(x=>x.priority==='A').slice(0,10).map(x=>'<div class="line"><span>'+esc(x.name)+'</span><span class="tag">'+esc(x.region||'HU')+'</span></div>').join('');
const query=$('find').value.toLocaleLowerCase('hu-HU'),region=$('region').value,priority=$('priority').value,status=$('brandStatus').value,sort=$('brandSort').value;
const statuses=[...new Set(db.brands.map(x=>String(x.status||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'hu'));
$('brandStatus').innerHTML='<option value="">Minden státusz</option>'+statuses.map(x=>'<option value="'+esc(x)+'" '+(x===status?'selected':'')+'>'+esc(x)+'</option>').join('');
const matchingBrands=db.brands.filter(x=>(!region||x.region===region)&&(!priority||x.priority===priority)&&(!status||x.status===status)&&(!query||[x.name,x.category,x.region,x.description,x.idea].join(' ').toLocaleLowerCase('hu-HU').includes(query))).sort((a,b)=>sort==='name'?String(a.name).localeCompare(String(b.name),'hu'):sort==='region'?String(a.region).localeCompare(String(b.region),'hu')||String(a.name).localeCompare(String(b.name),'hu'):String(a.priority||'Z').localeCompare(String(b.priority||'Z'))||String(a.name).localeCompare(String(b.name),'hu'));
$('brandCount').textContent=matchingBrands.length+' találat / '+db.brands.length+' márka';
$('brandRows').innerHTML=matchingBrands.map(x=>'<tr><td><b>'+esc(x.name)+'</b></td><td>'+esc(x.category)+'</td><td>'+esc(x.region||'HU')+'</td><td>'+esc(x.priority)+'</td><td>'+esc(x.status)+'</td><td><button class="btn" data-edit="brands" data-id="'+esc(x.id)+'">Szerkesztés</button></td></tr>').join('')||'<tr><td colspan="6">Nincs találat.</td></tr>';
const cq=$('contactFind').value.toLocaleLowerCase('hu-HU'),cv=$('contactVerified').value;
const contacts=db.contacts.filter(x=>(!cv||x.verified===cv)&&(!cq||[x.brand,x.name,x.role,x.email,x.phone].join(' ').toLocaleLowerCase('hu-HU').includes(cq)));
$('contactCount').textContent=contacts.length+' találat / '+db.contacts.length+' kapcsolat';
$('contactRows').innerHTML=contacts.map(x=>'<tr><td>'+esc(x.brand)+'</td><td><b>'+esc(x.name||x.role)+'</b><div class="hint">'+esc(x.role||'')+'</div></td><td>'+(String(x.email||'').includes('@')?'<a class="subtle-link" href="mailto:'+encodeURIComponent(String(x.email))+'">'+esc(x.email)+'</a>':esc(x.email))+'</td><td>'+esc(x.source)+'</td><td><span class="tag">'+esc(x.verified||'Kutatandó')+'</span><div class="hint">'+esc(x.verifiedAt||'')+'</div></td><td><button class="btn" data-edit="contacts" data-id="'+esc(x.id)+'">Szerkesztés</button></td></tr>').join('')||'<tr><td colspan="6">Nincs találat.</td></tr>';
$('dealGrid').innerHTML=stages.slice(0,4).map(s=>kpi(s,countStatus(s),'ügylet')).join('');
const kanbanStages=['Kutatás','Megkeresve','Tárgyalás','Ajánlat','Lezárva','Elutasítva'];
$('kanban').innerHTML=kanbanStages.map(stage=>'<section class="kanban-column"><h3>'+esc(stage)+' <span class="tag">'+countStatus(stage)+'</span></h3><div class="kanban-list">'+db.deals.filter(x=>x.status===stage).map(x=>'<article class="deal-card"><strong>'+esc(x.brand)+'</strong><span class="hint">'+esc(x.type||'')+' · '+money(x.value)+'</span>'+(x.nextDate?'<span class="hint">Következő: '+esc(x.nextDate)+'</span>':'')+'<label class="hint">Státusz<select data-deal-stage="'+esc(x.id)+'" aria-label="'+esc(x.brand)+' státusza">'+kanbanStages.map(s=>'<option '+(s===stage?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label><button class="btn" data-edit="deals" data-id="'+esc(x.id)+'">Részletek</button></article>').join('')+'</div></section>').join('');
$('dealRows').innerHTML=db.deals.map(x=>'<tr><td>'+esc(x.brand)+'</td><td>'+esc(x.type)+'</td><td>'+money(x.value)+'</td><td>'+esc(x.status)+'</td><td>'+esc(x.nextDate||'—')+'</td><td><button class="btn" data-edit="deals" data-id="'+esc(x.id)+'">Szerkesztés</button></td></tr>').join('');
$('bookingRows').innerHTML=db.bookings.map(x=>'<div class="panel line"><div><b>'+esc(x.title)+'</b><p>'+esc(x.date)+' · '+esc(x.venue)+' · '+money(x.fee)+'</p></div><button class="btn" data-edit="bookings" data-id="'+esc(x.id)+'">Szerkesztés</button></div>').join('')||'<div class="empty">Még nincs fellépés rögzítve.</div>';
$('campaignRows').innerHTML=db.campaigns.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.brand)+'</td><td>'+esc(x.views)+'</td><td>'+esc(x.reach)+'</td><td>'+esc(x.status)+'</td><td><button class="btn" data-edit="campaigns" data-id="'+esc(x.id)+'">Szerkesztés</button></td></tr>').join('');
const paid=db.deals.filter(x=>x.type==='Fizetett').reduce((a,x)=>a+(+x.value||0),0), barter=db.deals.filter(x=>x.type==='Barter').reduce((a,x)=>a+(+x.value||0),0),closed=db.deals.filter(x=>x.status==='Lezárva').reduce((a,x)=>a+(+x.value||0),0);
$('financeCards').innerHTML=kpi('Fizetett ajánlatok',money(paid),'Ajánlati érték')+kpi('Barter ajánlatok',money(barter),'Becsült érték')+kpi('Lezárt ügyletek',money(closed),'Nem számlázott tényadat')+kpi('Ügyletek',db.deals.length,'összesen');
const active=db.deals.filter(x=>!['Lezárva','Elutasítva'].includes(x.status)&&x.type!=='Barter');const weighted=active.filter(x=>x.probability!==''&&x.probability!=null&&Number.isFinite(Number(x.probability))).reduce((a,x)=>a+(Number(x.value)||0)*Math.max(0,Math.min(100,Number(x.probability)))/100,0);const contracted=db.deals.filter(x=>x.type!=='Barter').reduce((a,x)=>a+(Number(x.contractValue)||0),0),received=db.deals.filter(x=>x.type!=='Barter').reduce((a,x)=>a+(Number(x.received)||0),0);$('financeDetail').innerHTML='<h3>Üzleti előrejelzés és pénzbeérkezés</h3><div class="grid">'+kpi('Súlyozott ajánlati érték',money(weighted),'Csak megadott valószínűségekkel')+kpi('Szerződött érték',money(contracted),'Manuális adat')+kpi('Beérkezett összeg',money(received),'Manuális adat')+'</div><p class="hint">A barter kizárva; hibrid ügyleteknél csak a pénzbeli részt rögzítsd. Nem könyvelési vagy banki tényadat.</p>';
$('assetRows').innerHTML=db.assets.map(x=>'<div class="panel line"><div><b>'+esc(x.title)+'</b> · <a target="_blank" rel="noopener noreferrer" href="'+(String(x.url||'').startsWith('https://')?esc(x.url):'#')+'">Megnyitás</a></div><button class="btn" data-edit="assets" data-id="'+esc(x.id)+'">Szerkesztés</button></div>').join('')||'<div class="empty">Nincs médiaelem. Adj hozzá médiakit- vagy showreel-linket.</div>';
$('researchKpis').innerHTML=kpi('Márka',db.brands.length,'céges profil')+kpi('Hiányos forrás',db.brands.filter(x=>!x.source).length,'ellenőrzést igényel')+kpi('Kontakt',db.contacts.length,'rögzített adat')+kpi('Igazolt kontakt',db.contacts.filter(x=>x.verified==='Igazolt').length,'forrással');
$('researchRows').innerHTML=db.brands.filter(x=>!x.source).slice(0,20).map(x=>'<div class="line">'+esc(x.name)+' <span class="tag">Forrás hiányzik</span></div>').join('');
$('globalKpis').innerHTML=kpi('Magyar',db.brands.filter(x=>x.region==='HU').length,'HU')+kpi('Európai',db.brands.filter(x=>x.region==='EU').length,'EU')+kpi('Globális',db.brands.filter(x=>x.region==='Global').length,'Global')+kpi('Nemzetközi A',db.brands.filter(x=>x.region!=='HU'&&x.priority==='A').length,'prioritás');$('globalRows').innerHTML=db.brands.filter(x=>x.region!=='HU').slice(0,35).map(x=>'<div class="line"><span><b>'+esc(x.name)+'</b> <small class="muted">'+esc(x.category)+'</small></span><span class="tag">'+esc(x.region)+'</span></div>').join('')||'<div class="empty">Importálj nemzetközi márkákat.</div>';$('agencyRows').innerHTML=db.agencies.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.region)+'</td><td>'+esc(x.sector)+'</td><td>'+esc(x.contact)+'</td><td><button class="btn" data-edit="agencies" data-id="'+esc(x.id)+'">Szerkesztés</button></td></tr>').join('');$('taskRows').innerHTML=db.tasks.map(x=>'<div class="line"><span>'+esc(x.title)+' · '+esc(x.brand)+'</span><span>'+esc(x.due)+' <button class="btn" data-edit="tasks" data-id="'+esc(x.id)+'">Szerkesztés</button></span></div>').join('')||'<div class="empty">Nincs rögzített teendő.</div>';{const selection=$('pitchBrand').value;$('pitchBrand').innerHTML=brandOptions();if(db.brands.some(b=>b.name===selection))$('pitchBrand').value=selection;}}
function renderTaskQueue(){
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Budapest'});
 const query=$('taskSearch').value.toLocaleLowerCase('hu-HU'),view=$('taskView').value;
 const difference=due=>/^\d{4}-\d{2}-\d{2}$/.test(due||'')?Math.round((Date.parse(due+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):null;
 const done=t=>['Kész','Elvégezve'].includes(t.status);
 const filtered=db.tasks.filter(t=>{
  if(query&&![t.title,t.brand,t.status].join(' ').toLocaleLowerCase('hu-HU').includes(query))return false;
  const days=difference(t.due);
  if(view==='done')return done(t);
  if(view==='open')return !done(t);
  if(done(t))return view==='all';
  if(view==='overdue')return days!==null&&days<0;
  if(view==='today')return days===0;
  if(view==='week')return days!==null&&days>=0&&days<=7;
  return true;
 }).sort((a,b)=>String(a.due||'9999').localeCompare(String(b.due||'9999')));
 const overdue=db.tasks.filter(x=>!done(x)&&difference(x.due)!==null&&difference(x.due)<0).length;
 $('taskCount').textContent=filtered.length+' találat · '+overdue+' lejárt feladat';
 const taskTab=document.querySelector('[data-tab="tasks"]');if(taskTab)taskTab.textContent='◷ Teendők'+(overdue?' ('+overdue+')':'');
 $('taskRows').innerHTML=filtered.map(t=>{
  const days=difference(t.due),complete=done(t);
  return '<div class="line '+(complete?'task-done':'')+'"><div><b>'+esc(t.title||'Névtelen feladat')+'</b><div class="hint">'+esc(t.brand||'')+' · '+esc(t.status||'Nyitott')+'</div></div><div class="task-actions"><span class="'+(!complete&&days!==null&&days<0?'task-overdue':days===0?'task-today':'muted')+'">'+esc(t.due||'Nincs határidő')+(days!==null&&days<0&&!complete?' · Lejárt':'')+'</span><button class="btn" data-task-done="'+esc(t.id)+'">'+(complete?'Újranyitás':'✓ Kész')+'</button><button class="btn" data-edit="tasks" data-id="'+esc(t.id)+'">Szerkesztés</button></div></div>';
 }).join('')||'<div class="empty">Nincs a szűrőnek megfelelő feladat.</div>';
}
const mobileNav=document.createElement('nav');mobileNav.className='mobile-bottom';mobileNav.setAttribute('aria-label','Gyors navigáció');mobileNav.innerHTML=[['dashboard','⌂','Kezdőlap'],['brands','▦','Márkák'],['productions','▤','Produkció'],['content','▦','Tartalom'],['tasks','✓','Teendők']].map(([id,icon,label])=>'<button data-go="'+id+'"><span>'+icon+'</span>'+label+'</button>').join('');document.querySelector('.app').append(mobileNav);
document.querySelector('.top .toolbar').insertAdjacentHTML('beforeend','<button class="btn" id="themeSwitch">Téma váltása</button><button class="btn" id="globalSearchOpen">Keresés</button>');
const searchDialog=document.createElement('dialog');searchDialog.id='workspaceSearch';searchDialog.innerHTML='<div class="sectionhead"><h2>Globális keresés</h2><button class="btn" id="searchClose">Bezárás</button></div><input id="workspaceQuery" aria-label="Keresés a munkaterületen" placeholder="Márka, kapcsolat, ügylet, feladat…"><div id="workspaceResults"></div>';document.body.append(searchDialog);
function searchWorkspace(){const q=$('workspaceQuery').value.trim().toLocaleLowerCase('hu-HU');const types=[['brands','Márka'],['contacts','Kapcsolat'],['deals','Ügylet'],['tasks','Feladat'],['bookings','Fellépés'],['campaigns','Kampány'],['activities','Kapcsolati napló'],['assets','Média'],['agencies','Ügynökség'],...extraModules.map(([k,t,label])=>[k,label])];$('workspaceResults').innerHTML=q?types.flatMap(([k,label])=>(db[k]||[]).filter(x=>[x.name,x.title,x.brand,x.summary,x.role,x.status].join(' ').toLocaleLowerCase('hu-HU').includes(q)).slice(0,12).map(x=>'<div class="line"><div><b>'+esc(x.name||x.title||x.brand||label)+'</b><div class="hint">'+label+'</div></div><button class="btn" data-search-kind="'+k+'" data-search-id="'+esc(x.id)+'">Megnyitás</button></div>')).join('')||'<p>Nincs találat.</p>':'<p>Írj be egy keresőkifejezést.</p>';}
$('globalSearchOpen').onclick=()=>{if(document.body.classList.contains('cloudlocked'))return;searchWorkspace();searchDialog.showModal();$('workspaceQuery').focus();};
$('searchClose').onclick=()=>searchDialog.close();$('workspaceQuery').oninput=searchWorkspace;
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.body.classList.contains('cloudlocked')){e.preventDefault();if(!searchDialog.open)$('globalSearchOpen').click();}});
searchDialog.addEventListener('click',e=>{const b=e.target.closest('[data-search-kind]');if(!b)return;searchDialog.close();if(b.dataset.searchKind==='brands')showBrand360(b.dataset.searchId);else edit(b.dataset.searchKind,b.dataset.searchId);});
try{document.documentElement.dataset.theme=localStorage.getItem('brgs-theme')||'dark';}catch{}
$('themeSwitch').onclick=()=>{const t=document.documentElement.dataset.theme==='light'?'dark':'light';document.documentElement.dataset.theme=t;try{localStorage.setItem('brgs-theme',t);}catch{}};
document.querySelector('#booking .sectionhead').insertAdjacentHTML('afterend','<div class="grid" id="bookingSummary"></div>');
document.querySelector('#campaigns .sectionhead').insertAdjacentHTML('afterend','<div class="grid" id="campaignSummary"></div>');
function renderBusinessSummary(){const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Budapest'});const future=db.bookings.filter(b=>b.date>=today&&!['Törölve','Elutasítva'].includes(b.status));$('bookingSummary').innerHTML=kpi('Közelgő fellépések',future.length,'Rögzített dátum alapján')+kpi('Tervezett fellépési díj',money(future.reduce((a,b)=>a+(Number(b.fee)||0),0)),'Nem realizált bevétel');$('campaignSummary').innerHTML=kpi('Kampányok',db.campaigns.length,'Rögzített projektek')+kpi('Megtekintések',db.campaigns.reduce((a,b)=>a+(Number(b.views)||0),0),'Manuálisan rögzített összeg')+kpi('Elérések összege',db.campaigns.reduce((a,b)=>a+(Number(b.reach)||0),0),'Nem egyedi közönség');}
const brandCards=document.createElement('div');brandCards.id='brandCards';brandCards.className='brand-cards';brandCards.hidden=true;const brandTable=document.querySelector('#brands .tablewrap');brandTable.after(brandCards);
document.querySelector('#brands .sectionhead').insertAdjacentHTML('beforeend','<button class="btn" id="brandViewToggle" aria-pressed="false">Kártyanézet</button>');
let cardMode=false;try{cardMode=localStorage.getItem('brgs-brand-view')==='cards';}catch{}
function renderBrandCards(){brandCards.hidden=!cardMode;brandTable.hidden=cardMode;$('brandViewToggle').textContent=cardMode?'Táblázatnézet':'Kártyanézet';$('brandViewToggle').setAttribute('aria-pressed',String(cardMode));if(!cardMode)return;const ids=[...$('brandRows').querySelectorAll('[data-edit="brands"]')].map(b=>b.dataset.id);brandCards.innerHTML=ids.map(id=>{const b=db.brands.find(x=>String(x.id)===id);if(!b)return '';return '<article class="panel brand-card"><div class="brand-monogram">'+esc(String(b.name).split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase())+'</div><h3>'+esc(b.name)+'</h3><div class="hint">'+esc(b.category||'')+'</div><div class="brand-meta"><span class="tag">'+esc(b.region||'')+'</span><span class="tag">'+esc(b.priority||'B')+'</span></div><button class="btn" data-brand-view="'+esc(id)+'">Adatlap</button></article>';}).join('')||'<p>Nincs találat.</p>';}
$('brandViewToggle').onclick=()=>{cardMode=!cardMode;try{localStorage.setItem('brgs-brand-view',cardMode?'cards':'table');}catch{}renderBrandCards();};
let draggedDeal=null;
$('kanban').addEventListener('dragstart',e=>{const c=e.target.closest('.deal-card');if(!c||e.target.closest('button,select,input')){e.preventDefault();return;}draggedDeal=c.querySelector('[data-deal-stage]')?.dataset.dealStage||null;if(draggedDeal){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',draggedDeal);}});
$('kanban').addEventListener('dragover',e=>{if(draggedDeal&&e.target.closest('.kanban-column')){e.preventDefault();e.dataTransfer.dropEffect='move';}});
$('kanban').addEventListener('drop',e=>{const col=e.target.closest('.kanban-column');if(!draggedDeal||!col)return;e.preventDefault();const deal=db.deals.find(x=>String(x.id)===draggedDeal);const stage=col.dataset.stage;draggedDeal=null;if(deal&&['Kutatás','Megkeresve','Tárgyalás','Ajánlat','Lezárva','Elutasítva'].includes(stage)){deal.status=stage;put();render();}});
$('kanban').addEventListener('dragend',()=>{draggedDeal=null;});
function enableKanbanDrag(){const stages=['Kutatás','Megkeresve','Tárgyalás','Ajánlat','Lezárva','Elutasítva'];$('kanban').querySelectorAll('.kanban-column').forEach((c,i)=>c.dataset.stage=stages[i]);$('kanban').querySelectorAll('.deal-card').forEach(c=>c.draggable=true);}
function renderExtras(){for(const [key,title,label,fields] of extraModules){const rows=Array.isArray(db[key])?db[key]:(db[key]=[]);const sum=k=>rows.reduce((a,x)=>a+(Number(x[k])||0),0);$(key+'Kpis').innerHTML=kpi('Rekordok',rows.length,label)+(fields.some(x=>x[0]==='value')&&key!=='merch'&&key!=='rates'?kpi('Rögzített érték',money(sum('value')),'Manuális adat'):'')+(key==='controlling'||key==='productions'?kpi('Bevétel mínusz költség',money(sum('value')-sum('cost')),'Manuális kalkuláció'):'');$(key+'Rows').innerHTML=rows.map(x=>'<article class="line"><div><b>'+esc(x.title||'Névtelen rekord')+'</b><div class="hint">'+fields.filter(([k])=>k!=='title'&&x[k]!=null&&x[k]!=='').map(([k,l])=>esc(l)+': '+esc(x[k])).join(' · ')+'</div></div><button class="btn" data-edit="'+key+'" data-id="'+esc(x.id)+'">Szerkesztés</button></article>').join('')||'<div class="empty">Nincs rögzített adat.</div>';}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-extra-export]');if(!b)return;const m=extraModules.find(x=>x[0]===b.dataset.extraExport);if(m)tableCSV('brgs-'+m[0]+'.csv',m[3],db[m[0]]||[]);});
document.querySelector('#settings').insertAdjacentHTML('beforeend','<section class="panel"><h3>Helyi mentési előzmények</h3><p>Legfeljebb három, óránként készített helyi pillanatkép. Nem titkosított felhőmentés.</p><div id="snapshotList"></div></section>');
function renderSnapshots(){const target=$('snapshotList');if(isConfigured){target.textContent='Felhőmódban helyi pillanatképek nem érhetők el.';return;}try{const list=JSON.parse(localStorage.getItem(snapshotKey)||'[]');target.innerHTML=list.map((x,i)=>'<div class="line"><span>'+esc(new Date(x.at).toLocaleString('hu-HU'))+'</span><button class="btn" data-snapshot="'+i+'">Visszaállítás</button></div>').join('')||'<p>Nincs még pillanatkép.</p>';}catch{target.textContent='A mentési előzmények nem olvashatók.';}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-snapshot]');if(!b||isConfigured)return;try{const x=JSON.parse(localStorage.getItem(snapshotKey)||'[]')[Number(b.dataset.snapshot)];if(!x||!Array.isArray(x.data?.brands))return;if(!confirm('A visszaállítás felülírja a jelenlegi adatokat. Előtte JSON mentés ajánlott. Folytatod?'))return;backup();db=x.data;linkRecords();put();render();}catch(err){alert('Visszaállítási hiba: '+err.message);}});
const executive=document.createElement('section');executive.className='panel executive-focus';executive.id='productionFocus';document.querySelector('#dashboard .grid').after(executive);
function renderProductionFocus(){const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Budapest'});const rows=[...(db.productions||[]).map(x=>({...x,kind:'Forgatás',module:'productions'})),...(db.studio||[]).map(x=>({...x,kind:'Stúdió',module:'studio'})),...(db.content||[]).map(x=>({...x,kind:'Publikálás',module:'content'}))].filter(x=>x.date>=today&&!['Törölve','Elutasítva','Kész'].includes(x.status)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8);executive.innerHTML='<div class="eyebrow">PRODUCTION COMMAND CENTER</div><h2>Következő üzleti események</h2>'+rows.map(x=>'<div class="line"><div><b>'+esc(x.title)+'</b><div class="hint">'+esc(x.kind)+' · '+esc(x.date)+'</div></div><button class="btn" data-edit="'+esc(x.module)+'" data-id="'+esc(x.id)+'">Megnyitás</button></div>').join('')+(rows.length?'':'<p>Még nincs tervezett forgatás, stúdiófoglalás vagy publikálás.</p>')+'<div class="toolbar"><button class="btn primary" data-add="productions">+ Produkció</button><button class="btn" data-add="studio">+ Stúdiófoglalás</button><button class="btn" data-add="content">+ Tartalom</button></div>';}
const calendarPanel=document.createElement('section');calendarPanel.className='panel';calendarPanel.id='studioCalendar';document.querySelector('#studio .grid').after(calendarPanel);let calendarMonth=new Date();calendarMonth.setDate(1);
function renderStudioCalendar(){const y=calendarMonth.getFullYear(),m=calendarMonth.getMonth();const start=(new Date(y,m,1).getDay()+6)%7,days=new Date(y,m+1,0).getDate();const events=[...(db.studio||[]).map(x=>({...x,kind:'studio'})),...(db.productions||[]).map(x=>({...x,kind:'productions'}))].filter(x=>!['Törölve','Elutasítva'].includes(x.status));calendarPanel.innerHTML='<div class="sectionhead"><button class="btn" data-calendar-step="-1" aria-label="Előző hónap">‹</button><h3>'+esc(calendarMonth.toLocaleDateString('hu-HU',{year:'numeric',month:'long'}))+'</h3><button class="btn" data-calendar-step="1" aria-label="Következő hónap">›</button></div><div class="studio-calendar">'+['H','K','Sze','Cs','P','Szo','V'].map(x=>'<b>'+x+'</b>').join('')+'<span></span>'.repeat(start)+Array.from({length:days},(_,i)=>{const date=y+'-'+String(m+1).padStart(2,'0')+'-'+String(i+1).padStart(2,'0');return '<div class="calendar-day"><strong>'+(i+1)+'</strong>'+events.filter(x=>x.date===date).map(x=>'<button class="calendar-event" data-edit="'+x.kind+'" data-id="'+esc(x.id)+'">'+esc(x.title)+'</button>').join('')+'</div>';}).join('')+'</div>';}
calendarPanel.addEventListener('click',e=>{const b=e.target.closest('[data-calendar-step]');if(!b)return;calendarMonth.setMonth(calendarMonth.getMonth()+Number(b.dataset.calendarStep));renderStudioCalendar();});
function renderDeadlines(){const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Budapest'});const end=new Date(now+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+30);const limit=end.toISOString().slice(0,10);for(const key of ['contracts','exclusivity']){const rows=(db[key]||[]).filter(x=>x.deadline&&x.deadline<=limit&&!['Lezárt','Törölve'].includes(x.status));$(key+'Kpis').insertAdjacentHTML('beforeend',kpi('Lejárt / 30 napon belül',rows.length,'Ellenőrizendő határidők'));}}
const baseRender=render;
render=()=>{
 linkRecords();baseRender();renderExtras();renderTaskQueue();renderActivities();renderBusinessSummary();renderSnapshots();renderProductionFocus();renderStudioCalendar();renderDeadlines();renderBrandCards();enableKanbanDrag();mobileNav.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.go===location.hash.slice(1)));
 document.querySelectorAll('#brandRows [data-edit="brands"]').forEach(button=>{
  button.insertAdjacentHTML('beforebegin','<button class="btn" data-brand-view="'+esc(button.dataset.id)+'">Adatlap</button> ');
 });
};
function renderActivities(){
 const query=$('activitySearch').value.toLocaleLowerCase('hu-HU'),kind=$('activityType').value;
 const entries=db.activities.filter(x=>(!kind||x.type===kind)&&(!query||[x.brand,x.summary,x.outcome].join(' ').toLocaleLowerCase('hu-HU').includes(query))).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 $('activityCount').textContent=entries.length+' találat · '+db.activities.length+' bejegyzés';
 $('activityRows').innerHTML=entries.map(x=>'<div class="line"><div><b>'+esc(x.brand||'Nincs márka')+'</b> <span class="tag">'+esc(x.type||'Egyéb')+'</span><div>'+esc(x.summary||'Nincs összefoglaló')+'</div><div class="hint">'+esc(x.outcome||'')+'</div></div><div class="task-actions"><span class="muted">'+esc(x.date||'')+'</span><button class="btn" data-edit="activities" data-id="'+esc(x.id)+'">Szerkesztés</button></div></div>').join('')||'<div class="empty">Nincs a szűrőnek megfelelő kapcsolatfelvétel.</div>';
}
function safeHttps(url){try{const u=new URL(String(url||''));return u.protocol==='https:'?u.href:''}catch{return ''}}
function showBrand360(id){
 const brand=db.brands.find(x=>String(x.id)===String(id));if(!brand)return;
 const related=collection=>(db[collection]||[]).filter(x=>x.brandId?String(x.brandId)===String(brand.id):String(x.brand||'').trim().toLocaleLowerCase('hu-HU')===String(brand.name).trim().toLocaleLowerCase('hu-HU'));
 const contacts=related('contacts'),deals=related('deals'),tasks=related('tasks'),activities=related('activities');
 const links=[['Hivatalos weboldal',safeHttps(brand.website)],['Adatforrás',safeHttps(brand.source)]].filter(x=>x[1]);
 const lines=(items,formatter)=>items.length?items.map(formatter).join(''):'<p class="hint">Még nincs rögzített adat.</p>';
 brandDialog.innerHTML='<div class="brand-dialog-head"><div><div class="eyebrow">BRGS / BRAND INTELLIGENCE</div><h2>'+esc(brand.name)+'</h2><div class="brand-meta"><span class="tag">'+esc(brand.priority||'B')+' prioritás</span><span class="tag">'+esc(brand.region||'HU')+'</span><span class="tag">'+esc(brand.status||'Célpont')+'</span></div></div><button class="btn" data-brand-close aria-label="Adatlap bezárása">✕</button></div>'+
 '<div class="brand-dialog-grid"><section class="panel"><h3>Márkaprofil</h3><div class="hint">'+esc(brand.category||'Nincs kategória')+'</div><p>'+esc(brand.description||'Még nincs cégprofil.')+'</p><h4>Együttműködési ötlet</h4><p>'+esc(brand.idea||'Még nincs rögzített ötlet.')+'</p><div class="brand-links">'+links.map(([label,url])=>'<a class="btn" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>').join('')+'</div></section>'+
 '<section class="panel"><h3>Kapcsolatok <span class="tag">'+contacts.length+'</span></h3>'+lines(contacts,x=>'<div class="line"><div><b>'+esc(x.name||x.role||'Kapcsolat')+'</b><div class="hint">'+esc(x.role||'')+' · '+esc(x.verified||'Kutatandó')+'</div></div></div>')+'</section>'+
 '<section class="panel"><h3>Ügyletek <span class="tag">'+deals.length+'</span></h3>'+lines(deals,x=>'<div class="line"><span>'+esc(x.status||'Kutatás')+'</span><strong>'+money(x.value)+'</strong></div>')+'</section>'+
 '<section class="panel"><h3>Teendők <span class="tag">'+tasks.length+'</span></h3>'+lines(tasks,x=>'<div class="line"><div><b>'+esc(x.title||'Feladat')+'</b><div class="hint">'+esc(x.due||'Nincs határidő')+'</div></div><span class="tag">'+esc(x.status||'Nyitott')+'</span></div>')+'</section>'+
 '<section class="panel"><h3>Kapcsolati előzmények <span class="tag">'+activities.length+'</span></h3>'+lines(activities.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))),x=>'<div class="line"><div><b>'+esc(x.type||'Kapcsolat')+' · '+esc(x.date||'')+'</b><div class="hint">'+esc(x.summary||'')+'</div></div></div>')+'</section></div>'+
 '<div class="toolbar brand-dialog-actions"><button class="btn primary" data-brand-new="tasks" data-brand-id="'+esc(brand.id)+'">+ Feladat</button><button class="btn" data-brand-new="deals" data-brand-id="'+esc(brand.id)+'">+ Ügylet</button><button class="btn" data-brand-new="activities" data-brand-id="'+esc(brand.id)+'">+ Kapcsolatfelvétel</button><button class="btn" data-edit="brands" data-id="'+esc(brand.id)+'" data-brand-edit>Márka szerkesztése</button></div>';
 brandDialog.showModal();
}
document.addEventListener('click',event=>{
 const view=event.target.closest('[data-brand-view]');if(view){showBrand360(view.dataset.brandView);return;}
 if(event.target.closest('[data-brand-close]')){brandDialog.close();return;}
 if(event.target.closest('[data-brand-edit]')){brandDialog.close();return;}
 const add=event.target.closest('[data-brand-new]');if(!add)return;
 const brand=db.brands.find(x=>String(x.id)===add.dataset.brandId);if(!brand)return;
 brandDialog.close();edit(add.dataset.brandNew,Date.now());
 const field=document.querySelector('#editorFields [name="brand"]');if(field)field.value=brand.name;
});
const schema={brands:[['name','Márka'],['category','Szektor'],['region','Piac (HU / EU / Global)'],['priority','Prioritás (A / B / C)'],['status','Státusz'],['description','Cégprofil'],['idea','Együttműködési ötlet'],['website','Hivatalos URL'],['source','Forrás URL']],contacts:[['brand','Márka'],['name','Kapcsolattartó neve'],['role','Szerepkör'],['email','Üzleti e-mail'],['source','Forrás URL'],['verified','Ellenőrzöttség (Igazolt / Kutatandó)']],deals:[['brand','Márka'],['type','Típus (Fizetett / Barter / Hibrid)'],['value','Ajánlati érték HUF'],['status','Státusz'],['nextDate','Következő dátum (ÉÉÉÉ-HH-NN)']],bookings:[['title','Fellépés'],['date','Dátum'],['venue','Helyszín'],['fee','Díj HUF'],['status','Státusz']],campaigns:[['title','Kampány'],['brand','Márka'],['views','Megtekintés'],['reach','Elérés'],['status','Státusz']],assets:[['title','Eszköz neve'],['url','HTTPS URL']],agencies:[['name','Ügynökség'],['region','Ország / piac'],['sector','Szakterület'],['contact','Nyilvános kapcsolati útvonal'],['source','Hivatalos forrás']],tasks:[['title','Feladat'],['brand','Márka / kapcsolat'],['due','Határidő (ÉÉÉÉ-HH-NN)'],['status','Státusz']]};
schema.deals.push(['probability','Lezárási valószínűség (%)'],['contractValue','Szerződött érték HUF'],['received','Beérkezett összeg HUF']);
schema.contacts.push(['phone','Üzleti telefonszám'],['verifiedAt','Ellenőrzés dátuma (ÉÉÉÉ-HH-NN)'],['lastContact','Utolsó kapcsolatfelvétel'],['notes','Kapcsolati jegyzetek']);
schema.bookings.push(['organizer','Szervező'],['contractStatus','Szerződés állapota'],['rider','Technikai rider / hivatkozás'],['paymentStatus','Fizetési állapot']);
schema.campaigns.push(['deadline','Teljesítési határidő'],['deliverables','Vállalt tartalmak'],['notes','Megjegyzések']);
schema.activities=[['brand','Márka'],['type','Típus (E-mail / Telefon / Találkozó / Közösségi média / Egyéb)'],['date','Dátum (ÉÉÉÉ-HH-NN)'],['summary','Kapcsolatfelvétel összefoglalója'],['outcome','Eredmény / visszajelzés']];
for(const [key,title,label,fields] of extraModules)schema[key]=fields;
let editing=null;
function edit(type,id){let item=(db[type]||[]).find(x=>String(x.id)===String(id))||{id:Date.now()};editing={type,id:item.id};$('editorTitle').textContent='Szerkesztés – '+type;$('editorFields').innerHTML=schema[type].map(([k,l])=>'<label class="field '+(['description','idea'].includes(k)?'wide':'')+'">'+esc(l)+'<input name="'+k+'" value="'+esc(item[k]??'')+'"></label>').join('');for(const field of $('editorFields').querySelectorAll('input')){const k=field.name;const options=k==='status'&&type==='deals'?['Kutatás','Megkeresve','Tárgyalás','Ajánlat','Lezárva','Elutasítva']:k==='priority'&&type==='brands'?['A','B','C']:k==='region'&&type==='brands'?['HU','EU','Global']:k==='type'&&type==='activities'?['E-mail','Telefon','Találkozó','Közösségi média','Egyéb']:k==='status'&&type==='tasks'?['Nyitott','Folyamatban','Kész']:null;if(options){const select=document.createElement('select');select.name=k;for(const value of [...new Set([...(field.value?[field.value]:[]),...options])])select.add(new Option(value,value));if(field.value)select.value=field.value;field.replaceWith(select);continue;}if(['start','end'].includes(k)&&type==='studio')field.type='time';if(['date','due','nextDate','deadline','verifiedAt','lastContact'].includes(k)){if(!field.value||/^\d{4}-\d{2}-\d{2}$/.test(field.value))field.type='date';}if(['value','fee','views','reach','contractValue','received','probability','cost','quantity','engagement'].includes(k)){field.type='number';field.min='0';field.step=k==='probability'?'0.1':'1';if(k==='probability')field.max='100';}if(['description','idea','notes','summary','outcome','deliverables','ingredients'].includes(k)){const area=document.createElement('textarea');area.name=k;area.value=field.value;field.replaceWith(area);}if(k==='title'||(k==='name'&&type==='brands'))field.required=true;}$('editor').showModal()}
$('editorForm').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));data.id=editing.id;let a=db[editing.type];if(editing.type==='studio'&&!['Törölve','Elutasítva'].includes(data.status)){if(!data.date||!data.start||!data.end||data.start>=data.end){alert('Adj meg érvényes dátumot és kezdő/befejező időpontot.');return;}const conflict=a.find(x=>String(x.id)!==String(data.id)&&x.date===data.date&&!['Törölve','Elutasítva'].includes(x.status)&&x.start&&x.end&&data.start<x.end&&data.end>x.start);if(conflict){alert('Ütköző stúdiófoglalás: '+conflict.title);return;}}if(editing.type==='brands'){data.name=String(data.name||'').trim();if(!data.name||a.some(b=>String(b.id)!==String(data.id)&&String(b.name).trim().toLocaleLowerCase('hu-HU')===data.name.toLocaleLowerCase('hu-HU'))){alert('Adj meg egyedi márkanevet.');return;}const previous=a.find(b=>String(b.id)===String(data.id));if(previous&&previous.name!==data.name){for(const key of recordCollections)for(const row of db[key]||[])if(String(row.brand||'').trim().toLocaleLowerCase('hu-HU')===String(previous.name).trim().toLocaleLowerCase('hu-HU'))row.brand=data.name;}}const i=a.findIndex(x=>String(x.id)===String(data.id));if(data.brand){const b=db.brands.find(b=>String(b.name).trim().toLocaleLowerCase('hu-HU')===String(data.brand).trim().toLocaleLowerCase('hu-HU'));data.brandId=b?String(b.id):'';}if(i<0)a.push(data);else a[i]={...a[i],...data};linkRecords();put();$('editor').close();render()};
$('cancelEdit').onclick=()=>$('editor').close();
document.addEventListener('click',e=>{let b=e.target.closest('[data-tab]');if(b){go(b.dataset.tab);return}b=e.target.closest('[data-go]');if(b){go(b.dataset.go);return}b=e.target.closest('[data-add]');if(b){edit(b.dataset.add,Date.now());return}b=e.target.closest('[data-edit]');if(b)edit(b.dataset.edit,b.dataset.id)});
[['newBrand','brands'],['brandAdd','brands'],['addContact','contacts'],['addDeal','deals'],['addBooking','bookings'],['addCampaign','campaigns'],['addAsset','assets'],['addAgency','agencies'],['addTask','tasks']].forEach(([id,type])=>$(id).onclick=()=>edit(type,Date.now()));
['find','region','priority','brandStatus','brandSort'].forEach(id=>$(id).addEventListener(id==='find'?'input':'change',render));
['contactFind','contactVerified'].forEach(id=>$(id).addEventListener(id==='contactFind'?'input':'change',render));
['taskSearch','taskView'].forEach(id=>$(id).addEventListener(id==='taskSearch'?'input':'change',renderTaskQueue));
['activitySearch','activityType'].forEach(id=>$(id).addEventListener(id==='activitySearch'?'input':'change',renderActivities));
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-task-done]');if(!button)return;
 const task=db.tasks.find(x=>String(x.id)===button.dataset.taskDone);if(!task)return;
 task.status=['Kész','Elvégezve'].includes(task.status)?'Nyitott':'Kész';put();render();
});
document.addEventListener('change',event=>{
 const field=event.target.closest('[data-deal-stage]');if(!field)return;
 const deal=db.deals.find(x=>String(x.id)===field.dataset.dealStage);
 if(!deal)return;deal.status=field.value;put();render();
});
let draftBrand='';
$('pitchBrand').addEventListener('change',()=>{$('pitchOut').value='';draftBrand='';});
$('generate').onclick=()=>{draftBrand=$('pitchBrand').value;const brand=$('pitchBrand').value,type=$('pitchType').selectedOptions[0].textContent,idea=$('pitchIdea').value.trim();$('pitchOut').value='Tárgy: Bürgés Tamás × '+brand+' – '+type+'\n\nKedves '+brand+' csapat!\n\nBürgés Tamás gasztronómiai tartalomkészítőként és videós produkciós partnerként szeretne egy, a márkához illeszkedő együttműködési koncepciót megosztani.\n\n'+(idea||'[Ide írd a konkrét kreatív javaslatot.]')+'\n\nSzívesen egyeztetnénk a tartalmi formátumokról, az ütemezésről és a kölcsönös értékteremtésről.\n\nÜdvözlettel,\nBRGS Management\n[Kapcsolati adatok]';};
$('copyPitch').onclick=()=>navigator.clipboard.writeText($('pitchOut').value||'').then(()=>alert('Másolva')).catch(()=>alert('Jelöld ki és másold a szöveget.'));
$('copyPrompt').onclick=()=>navigator.clipboard.writeText('Írj ellenőrizhető, személyes magyar szponzorációs megkeresést Bürgés Tamás részére. Márka: '+$('pitchBrand').value+'. Típus: '+$('pitchType').value+'. Ötlet: '+$('pitchIdea').value+'. Ne találj ki követőszámot vagy korábbi együttműködést.').then(()=>alert('AI prompt másolva')).catch(()=>alert('Másolás nem támogatott.'));
$('logPitch').onclick=()=>{
 const draft=$('pitchOut').value.trim(),brand=$('pitchBrand').value;
 if(!draft||!brand||brand!==draftBrand){alert('Előbb készíts egy ajánlattervezetet.');return;}
 db.activities.push({id:Date.now(),brand,type:'E-mail',date:new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Budapest'}),summary:'Ajánlattervezet elkészült',outcome:'Tervezet – még nincs elküldve',draft});
 put();render();alert('Az ajánlattervezet bekerült a kapcsolati naplóba. E-mailt nem küldtünk.');
};
function download(name,body,type){const blob=new Blob([body],{type}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function safeCsvCell(value){let v=String(value??'');if(/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
function tableCSV(name,columns,rows){const csv=[columns.map(x=>safeCsvCell(x[1])).join(';'),...rows.map(row=>columns.map(([key])=>safeCsvCell(row[key])).join(';'))].join('\r\n');download(name,'\ufeff'+csv,'text/csv;charset=utf-8')}
$('contactsCSV').onclick=()=>tableCSV('brgs-kapcsolatok.csv',[['brand','Márka'],['name','Kapcsolattartó'],['role','Szerepkör'],['email','E-mail'],['source','Forrás'],['verified','Ellenőrzöttség']],db.contacts);
$('dealsCSV').onclick=()=>tableCSV('brgs-ugyletek.csv',[['brand','Márka'],['type','Típus'],['value','Érték HUF'],['status','Státusz'],['nextDate','Következő lépés dátuma']],db.deals);
$('activityCSV').onclick=()=>tableCSV('brgs-kapcsolati-naplo.csv',[['brand','Márka'],['type','Típus'],['date','Dátum'],['summary','Összefoglaló'],['outcome','Eredmény']],db.activities);
const icsEscape=s=>String(s??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
$('tasksICS').onclick=()=>{
 const events=db.tasks.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.due)&&!['Kész','Elvégezve'].includes(x.status)).map(x=>{
  const date=x.due.replace(/-/g,'');
  return ['BEGIN:VEVENT','UID:brgs-'+encodeURIComponent(String(x.id))+'@business-os','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'').replace('Z','Z'),'DTSTART;VALUE=DATE:'+date,'SUMMARY:'+icsEscape(x.title||'BRGS feladat'),'DESCRIPTION:'+icsEscape(x.brand||''),'END:VEVENT'].join('\r\n');
 });
 download('brgs-feladatnaptar.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BRGS//Business OS//HU',...events,'END:VCALENDAR'].join('\r\n'),'text/calendar;charset=utf-8');
};
function backup(){download('brgs-business-os-backup.json',JSON.stringify({format:'BRGS-OS-v1',exportedAt:new Date().toISOString(),...db},null,2),'application/json')}
$('backup').onclick=backup;$('exportJSON').onclick=backup;
$('exportCSV').onclick=()=>{const columns=['name','category','region','priority','status','website','source'];tableCSV('brgs-markak.csv',columns.map(x=>[x,x]),db.brands)};
$('importButton').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const obj=JSON.parse(await f.text());if(obj?.format!=='BRGS-OS-v1')throw Error('Kizárólag saját BRGS mentés importálható.');const brands=Array.isArray(obj)?obj:Array.isArray(obj.brands)?obj.brands:Array.isArray(obj.SEED)?obj.SEED:null;if(!brands)throw Error('Nem található brands tömb. A v6-os rendszer Mentés / Export menüjéből készített JSON-fájl kell.');const collections=['contacts','deals','bookings','campaigns','assets','agencies','tasks','activities',...extraModules.map(m=>m[0])];const validRows=rows=>Array.isArray(rows)&&rows.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.values(x).every(v=>v===null||['string','number','boolean'].includes(typeof v)));if(!validRows(brands)||brands.some(x=>typeof x.name!=='string'||!x.name.trim())||new Set(brands.map(x=>x.name.trim().toLocaleLowerCase('hu-HU'))).size!==brands.length||collections.some(k=>obj[k]!==undefined&&!validRows(obj[k])))throw Error('Érvénytelen vagy ismétlődő rekordok.');for(const rows of [brands,...collections.map(k=>obj[k]||[])]){const ids=rows.map((x,i)=>String(x.id||i+1));if(new Set(ids).size!==ids.length)throw Error('Ismétlődő azonosító.');}if(!confirm('Az import felülírja a helyi márka-adatokat. Előbb készítettél biztonsági mentést?'))return;db.brands=brands.map((x,i)=>({...x,id:x.id||i+1,region:x.region||'HU',priority:x.priority||'B'}));for(const k of ['contacts','deals','bookings','campaigns','assets','agencies','tasks','activities',...extraModules.map(m=>m[0])])if(Array.isArray(obj[k]))db[k]=obj[k].map((x,i)=>({...x,id:x.id||i+1}));put();render();$('importMessage').textContent=db.brands.length+' célpont importálva.'}catch(err){$('importMessage').textContent='Import hiba: '+err.message}e.target.value=''};
window.addEventListener('focus',async()=>{
 if(!cloudflareApi||!cloudUser||dirty||saving)return;
 try{const latest=await cfRequest('/api/workspace');if(cloudUser&&!dirty&&!saving&&latest.data&&latest.revision>cloudRevision){db=latest.data;cloudRevision=latest.revision;render();cloudState('Frissítve egy másik eszközről');}}
 catch(error){cloudState('Szinkron nem elérhető: '+error.message);}
});
window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(tabs.some(t=>t[0]===id)&&!document.getElementById(id).classList.contains('active'))go(id);});
go(location.hash.slice(1)&&tabs.some(t=>t[0]===location.hash.slice(1))?location.hash.slice(1):'dashboard');void initCloud().then(()=>{if(!isConfigured)return loadBrandSeed();});
})();
