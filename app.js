'use strict';
const $=id=>document.getElementById(id), by=(sel)=>[...document.querySelectorAll(sel)];
let evidenceRegister=new Map(), birthClaims=new Map(),gedHash='',tree=null,focus=null,view='pedigree',mode='flags',page=0,loadedName='',chartSvg=null,activePage='overview',timer;
let tracedPerson = null;
let showFrontier = false;
let branchTrail = [];
let branchTarget = '';
let branchAncestors = [];
const frontierGrades = new Set(['candidate', 'provisional', 'unproven']);
const sample=`0 HEAD
1 SOUR Fictional sample
1 GEDC
2 VERS 5.5.1
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Avery /Example/
1 BIRT
2 DATE 1981
1 SOUR @S1@
0 @I2@ INDI
1 NAME Morgan /Example/
1 BIRT
2 DATE 1955
1 SOUR @S1@
0 @I3@ INDI
1 NAME Rowan /Field/
1 BIRT
2 DATE 1957
1 SOUR @S2@
0 @I4@ INDI
1 NAME Ellis /Example/
1 BIRT
2 DATE 1929
1 DEAT
2 DATE 1998
1 SOUR @S3@
0 @I5@ INDI
1 NAME Clara /Vale/
1 BIRT
2 DATE 1932
1 DEAT
2 DATE 2006
1 SOUR @S3@
0 @I6@ INDI
1 NAME Taylor /Field/
1 BIRT
2 DATE 1931
1 SOUR @S2@
0 @I7@ INDI
1 NAME Robin /Lane/
1 BIRT
2 DATE 1934
1 SOUR @S2@
0 @I8@ INDI
1 NAME Arthur /Example/
1 BIRT
2 DATE 1902
0 @I9@ INDI
1 NAME Jane /Meadow/
1 BIRT
2 DATE 1904
1 SOUR @S3@
0 @I10@ INDI
1 NAME Casey /Example/
1 BIRT
2 DATE 1984
1 SOUR @S1@
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I3@
1 CHIL @I1@
1 CHIL @I10@
1 SOUR @S1@
0 @F2@ FAM
1 HUSB @I4@
1 WIFE @I5@
1 CHIL @I2@
1 SOUR @S3@
0 @F3@ FAM
1 HUSB @I6@
1 WIFE @I7@
1 CHIL @I3@
1 SOUR @S2@
0 @F4@ FAM
1 HUSB @I8@
1 WIFE @I9@
1 CHIL @I4@
0 @S1@ SOUR
1 TITL Fictional household register
1 NOTE Illustration only; not a real source.
0 @S2@ SOUR
1 TITL Fictional Field family census
1 NOTE Illustration only; not a real source.
0 @S3@ SOUR
1 TITL Fictional Example family history
1 NOTE Illustration only; not a real source.
0 TRLR`;
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),3600)}
function go(p){activePage=p;by('.page').forEach(e=>e.classList.toggle('active',e.id===p));by('.nav').forEach(e=>{e.classList.toggle('active',e.dataset.page===p);e.setAttribute('aria-current',e.dataset.page===p?'page':'false')});if(p==='tree'&&tree)renderGraph();if(p==='evidence'&&tree)renderEvidence();window.scrollTo(0,0)}
by('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));by('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
for(const id of ['loadTop','loadHero','loadTree','loadEmpty','loadEvidence']) $(id).onclick=()=>$('file').click();
for(const id of ['demo','demoTree'])$(id).onclick=()=>load(sample,'Fictional sample data',true);
$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;if(/\.zip$/i.test(f.name)){try{await openPackage(f)}catch(e){toast(e.message)}finally{$('file').value=''}return}try{const buf=await f.arrayBuffer(),a=new Uint8Array(buf);let enc=a[0]===255&&a[1]===254?'utf-16le':a[0]===254&&a[1]===255?'utf-16be':'utf-8';const raw=new TextDecoder(enc).decode(buf);if(load(raw,f.name,false)){gedHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),b=>b.toString(16).padStart(2,'0')).join('');if(confirm('Remember this private tree in this browser? Anyone using this browser profile may access it.')) await rememberTree(raw,f.name);else await forgetTree()}}catch(e){toast('Could not read the file: '+e.message)}$('file').value=''};
function load(raw,label,isSample){try{evidenceRegister.clear();birthClaims.clear();gedHash='';queueMicrotask(refreshAssessments);const t=Ged.parse(raw);tree=t;clearBranch();tracedPerson=null;showFrontier=false;loadedName=label;focus=t.people.has('@I1@')?'@I1@':t.people.keys().next().value;view='pedigree';page=0;mode='flags';$('personQuery').value='';$('pathQuery').value='';$('evSearch').value='';$('endpointQuery').value='';$('endpointMissing').value='';$('dataLabel').textContent=isSample?'Fictional sample':'File loaded';$('metricsCaption').textContent=label+' · browser-local dataset';$('fileStatus').textContent=label+' · '+t.people.size.toLocaleString()+' people, loaded locally';metrics(t);$('treeEmpty').hidden=true;$('treeWorkspace').hidden=false;$('evidenceEmpty').hidden=true;$('evidenceWorkspace').hidden=false;$('exportDossier').disabled=false;fillSelect('personSelect','',focus);fillSelect('pathTarget','',null);if (!openBranchShortcut()) setView('pedigree');go('tree');toast('Loaded '+t.people.size.toLocaleString()+' individuals'+(t.invalid?' ('+t.invalid+' malformed lines)':''));return true;}catch(e){toast(e.message);return false}}
function metrics(t){for(const [id,n] of [['peopleCount',t.people.size],['familyCount',t.families.size],['sourceCount',t.sources.size],['relCount',t.pairs.size],['evSources',t.sources.size],['evCited',[...t.people.values()].filter(p=>p.cites.size).length],['evFlags',t.flags.length],['overviewFlags',t.flags.length]])$(id).textContent=n.toLocaleString()}
$('clearData').onclick=async()=>{await forgetTree();evidenceRegister.clear();birthClaims.clear();gedHash='';tree=null;clearBranch();refreshAssessments();focus=null;tracedPerson=null;loadedName='';chartSvg=null;$('traceParents').replaceChildren();$('traceStatus').textContent='';$('chart').replaceChildren();$('endpointRows').replaceChildren();$('endpointCount').textContent='';$('endpointQuery').value='';$('graphSummary').textContent='';$('personCard').replaceChildren();$('evRows').replaceChildren();$('personSelect').replaceChildren();$('pathTarget').replaceChildren();$('personQuery').value='';$('pathQuery').value='';$('evSearch').value='';$('treeEmpty').hidden=false;$('treeWorkspace').hidden=true;$('evidenceEmpty').hidden=false;$('evidenceWorkspace').hidden=true;$('exportDossier').disabled=true;for(const id of ['peopleCount','familyCount','relCount','sourceCount','overviewFlags','evSources','evCited','evFlags','graphSummary','evPage'])$(id).textContent='—';$('fileStatus').textContent='No file loaded · GEDCOM stays on your device';$('dataLabel').textContent='No file loaded';$('metricsCaption').textContent='Open a GEDCOM to calculate statistics';go('overview');toast('Loaded records cleared')};
function fillSelect(id,query,selected){const select=$(id);const q=query.toLowerCase().trim(),people=[...tree.people.values()].filter(p=>!q||p.name.toLowerCase().includes(q)||p.id.toLowerCase().includes(q)||(p.birthPlace||'').toLowerCase().includes(q)||(p.children||[]).some(n=>['NAME','ALIA'].includes(n.tag)&&String(n.value).toLowerCase().includes(q))).sort((a,b)=>a.name.localeCompare(b.name));select.replaceChildren();for(const p of people){const o=document.createElement('option');o.value=p.id;o.textContent=p.name+' · '+p.id+(birthDisplay(p)?' · '+birthDisplay(p):'');select.append(o)}if(selected&&people.some(p=>p.id===selected))select.value=selected;else if(people.length)select.value=people[0].id;}
$('personQuery').oninput=()=>{if(!tree)return;fillSelect('personSelect',$('personQuery').value,focus);if($('personSelect').options.length===1){focus=$('personSelect').value;tracedPerson=null;renderGraph()}};const focusButton=element('button','Show selected person','btn primary');$('personSelect').after(focusButton);focusButton.onclick=()=>setFocus($('personSelect').value);$('personSelect').onchange=()=>setFocus($('personSelect').value);$('personQuery').onkeydown=e=>{if(e.key==='Enter'&&$('personSelect').value){e.preventDefault();setFocus($('personSelect').value)}};$('personSelect').onkeydown=e=>{if(e.key==='Enter')setFocus($('personSelect').value)};$('pathQuery').oninput=()=>{if(tree)fillSelect('pathTarget',$('pathQuery').value,$('pathTarget').value)};$('depth').onchange=()=>renderGraph();$('pathButton').onclick=()=>renderGraph();$('pathTarget').onchange=()=>renderGraph();
function setFocus(id){if(!tree?.people.has(id))return;focus=id;tracedPerson=null;$('personQuery').value='';fillSelect('personSelect','',id);renderGraph();}
function setView(v){if(v!==view)tracedPerson=null;view=v;by('.view').forEach(e=>e.classList.toggle('active',e.dataset.view===v));$('pathControls').hidden=v!=='path';renderGraph()}
by('.view').forEach(b=>b.onclick=()=>setView(b.dataset.view));
function element(tag,txt,cls){const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;if(cls)el.className=cls;return el}
function linkPerson(id){const b=element('button',tree.people.get(id)?.name||id,'personLink');b.onclick=()=>setFocus(id);return b}
function recordLines(n,depth=0){return n?(' '.repeat(depth*2)+n.tag+(n.value?' '+n.value:'')+'\n'+n.children.map(c=>recordLines(c,depth+1)).join('')):''}
function personCard(id=focus){const p=tree.people.get(id),c=$('personCard');c.replaceChildren(element('h3',p.name),element('p',p.id,'footnote'));const dl=element('dl');for(const [k,v] of [['Born',birthDisplay(p)],['Birthplace',p.birthPlace],['Died',p.death]])if(v)dl.append(element('dt',k),element('dd',v));c.append(dl);const birthClaim=birthClaims.get(id);if(birthClaim)c.append(claimDetails('Evidence for birth date',birthClaim));c.append(element('h4','Identity assessment'),element('p',explicitEvidenceGrade(p).label));for(const [k,ids] of [['Parents',p.parents],['Partner roles',p.spouses],['Children',p.childrenIds]]){c.append(element('h4',k));if(ids.length)ids.forEach(id=>c.append(linkPerson(id)));else c.append(element('p','No recorded link','footnote'))}
c.append(element('h4','Parentage assessments'));for(const parent of p.parents){const a=evidenceRegister.get(parent+'|'+id);c.append(element('p',(tree.people.get(parent)?.name||parent)+': '+(a?.grade||'unassessed')));if(a?.claim_evidence)c.append(claimDetails('Evidence for this link',a.claim_evidence));else if(a)c.append(element('p',a.rationale+' · '+a.source,'footnote'))}c.append(element('h4','Source pointers'));let cites=new Set(p.cites);for(const id of p.familyIds)for(const s of tree.families.get(id)?.cites||[])cites.add(s);if(!cites.size)c.append(element('p','No direct or family source pointer','footnote'));for(const id of cites){const s=tree.sources.get(id),d=element('details');d.append(element('summary',s?.title||id));d.append(element('pre',s?recordLines(s):'Source ID not found'));c.append(d)}const detail=element('details');detail.append(element('summary','Full individual record'),element('pre',recordLines(p)));c.append(detail);for(const id of p.familyIds){const f=tree.families.get(id),d=element('details');d.append(element('summary','Family record '+id),element('pre',recordLines(f)));c.append(d)}}
const NS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs={},text){const n=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text!==undefined)n.textContent=text;return n}
function makeSvg(w,h){const s=svgEl('svg',{xmlns:NS,width:w,height:h,viewBox:'0 0 '+w+' '+h,role:'img','aria-label':'Genealogy chart'});s.dataset.fullWidth=w;s.dataset.fullHeight=h;s.append(svgEl('rect',{width:w,height:h,fill:'#f8faf6'}));return s}
function titleNode(g,txt){g.append(svgEl('title',{},txt))}
function labelName(n,max=25){return n.length>max?n.slice(0,max-1)+'…':n}
function boxNode(s,id,x,y,w=166,h=55,links=null,activate=setFocus){const p=tree.people.get(id),is=id===focus;const pairs=links||p.childrenIds.map(c=>[id,c]);const grades=[...new Set(pairs.map(([a,b])=>evidenceRegister.get(a+'|'+b)?.grade||'unknown'))];const grade=grades.length===1?(grades[0]==='unknown'?null:grades[0]):grades.length>1?'mixed':null;const color=grade==='mixed'?'#b78a28':grade?relationshipColor(...pairs.find(([a,b])=>evidenceRegister.get(a+'|'+b)?.grade===grade)):'#87918d';const g=svgEl('g',{class:'node',tabindex:'0',role:'button','aria-label':p.name});g.append(svgEl('rect',{x:x-w/2,y:y-h/2,width:w,height:h,rx:8,fill:is?'#216e62':grade?color:'#e8efeb',stroke:is?'#18594f':color,'stroke-width':1.5,'stroke-dasharray':grade==='historical pending'?'5 3':'none'}));g.append(svgEl('rect',{x:x-w/2+2,y:y-h/2+3,width:4,height:h-6,rx:2,fill:color}));g.append(svgEl('text',{x:x-w/2+12,y:y-10,fill:is||grade?'#fff':'#183e35','font-family':'Georgia,serif','font-size':12,'font-weight':600},labelName(p.name,w===166 ? 23 : Math.floor((w-22)/6.5))),svgEl('text',{x:x-w/2+12,y:y+3,fill:is||grade?'#fff':'#40564d','font-size':9},labelName([birthDisplay(p),p.death].filter(Boolean).join(' – ')||id,26)));if(!is)g.append(svgEl('text',{x:x+w/2-7,y:y+15,'text-anchor':'end','font-size':8,'font-weight':700,fill:grade?'#fff':'#40564d'},grade==='historical pending'?'LINK: HISTORICAL':grade==='mixed'?'LINKS: MIXED':grade?'LINK: '+grade.toUpperCase():'LINK: NOT ASSESSED'));titleNode(g,p.name+' · displayed relationship links: '+(grades.join(', ')||'not assessed'));g.addEventListener('click',()=>activate(id));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(id)}});s.append(g);return g}
function strokeEdge(s,x1,y1,x2,y2,signal=true){const mid=(y1+y2)/2;s.append(svgEl('path',{d:'M '+x1+' '+y1+' V '+mid+' H '+x2+' V '+y2,fill:'none',stroke:signal?'#8fa99a':'#b77e19','stroke-width':1.4,'stroke-dasharray':signal?'none':'5 4'}))}
function pedigree(){const depth=Number($('depth').value),a=Ged.ancestors(tree,focus,depth);const levels=a.levels,w=Math.max(680,(Math.max(...levels.map(l=>l.length))+1)*185+30),h=levels.length*115+35,s=makeSvg(w,h),pos=new Map();levels.forEach((l,g)=>{let y=h-65-g*115;l.forEach((id,i)=>pos.set(id,{x:(i+1)*w/(l.length+1),y}));s.append(svgEl('text',{x:12,y:y-34,fill:'#71847b','font-size':11,'font-family':'system-ui'},g===0?'FOCUS':'GEN '+g))});for(const e of a.edges){let p=pos.get(e.parent),c=pos.get(e.child);if(p&&c)strokeEdge(s,c.x,c.y-27,p.x,p.y+27,e.signal)}for(const [id,p] of pos)boxNode(s,id,p.x,p.y);$('graphSummary').textContent=a.seen.size+' unique people · '+(levels.length-1)+' ancestor generations';return s}
function fan(){const requested=Number($('depth').value)||Infinity;if(requested>6)return radialAncestry();const depth=requested,cx=350,cy=350,R=320,s=makeSvg(700,700),rStep=R/(depth+1);let count=0;const point=(r,a)=>[cx+r*Math.cos(a),cy+r*Math.sin(a)];function segment(id,g,a,b,branch,child){if(g>depth||!id||!tree.people.has(id)||branch.has(id))return;count++;const p=tree.people.get(id),r0=g*rStep,r1=(g+1)*rStep,a1=a+.005,b1=b-.005,[x1,y1]=point(r1,a1),[x2,y2]=point(r1,b1),[x3,y3]=point(r0,b1),[x4,y4]=point(r0,a1),big=b1-a1>Math.PI?1:0;const gr=svgEl('g',{class:'node',tabindex:0,role:'button','aria-label':p.name});gr.append(svgEl('path',{d:'M'+x1+','+y1+' A'+r1+','+r1+' 0 '+big+' 1 '+x2+','+y2+' L'+x3+','+y3+' A'+r0+','+r0+' 0 '+big+' 0 '+x4+','+y4+' Z',fill:relationshipColor(id,child), 'fill-opacity':.28,stroke:relationshipColor(id,child),'stroke-width':2,'stroke-dasharray':evidenceRegister.get(id+'|'+child)?.grade==='historical pending'?'5 3':'none'}));titleNode(gr,p.name);let [tx,ty]=point((r0+r1)/2,(a+b)/2);if((b-a)*(r0+r1)/2>48)gr.append(svgEl('text',{x:tx,y:ty,'text-anchor':'middle','font-size':g>3?9:11,'font-family':'system-ui',fill:'#254e42','dominant-baseline':'middle'},labelName(p.name,g>3?12:18)));gr.addEventListener('click',()=>setFocus(id));gr.addEventListener('keydown',e=>{if(e.key==='Enter')setFocus(id)});s.append(gr);const ps=p.parents,next=new Set([...branch,id]);ps.forEach((parent,i)=>segment(parent,g+1,a+(b-a)*i/Math.max(2,ps.length),a+(b-a)*(i+1)/Math.max(2,ps.length),next,id))}
const p=tree.people.get(focus);p.parents.forEach((id,i)=>segment(id,1,-Math.PI/2+2*Math.PI*i/Math.max(2,p.parents.length),-Math.PI/2+2*Math.PI*(i+1)/Math.max(2,p.parents.length),new Set([focus]),focus));s.append(svgEl('circle',{cx,cy,r:rStep,fill:'#216e62',stroke:'#1c5649'}),svgEl('text',{x:cx,y:cy,'text-anchor':'middle','font-family':'system-ui','font-size':11,fill:'white','font-weight':600},labelName(p.name,18)));$('graphSummary').textContent=(count+1)+' displayed ancestor positions · fan repeats collapsed ancestors; fan limited to 6 generations — use horizontal pedigree for deeper ancestry';return s}
function household(){const p=tree.people.get(focus),rows=[p.parents,[focus,...p.spouses],p.childrenIds],w=Math.max(690,(Math.max(...rows.map(r=>r.length))+1)*185+30),s=makeSvg(w,360),pos=new Map();rows.forEach((r,i)=>r.forEach((id,j)=>pos.set(id,{x:(j+1)*w/(r.length+1),y:60+i*120})));for(const id of p.parents){let a=pos.get(id),b=pos.get(focus);strokeEdge(s,b.x,b.y-27,a.x,a.y+27,tree.pairs.get(id+'|'+focus)?.signal)}for(const id of p.childrenIds){let a=pos.get(id),b=pos.get(focus);strokeEdge(s,a.x,a.y-27,b.x,b.y+27,tree.pairs.get(focus+'|'+id)?.signal)}for(const id of p.spouses){const a=pos.get(id),b=pos.get(focus);s.append(svgEl('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#658d7d','stroke-width':2}))}for(const [id,pt] of pos)boxNode(s,id,pt.x,pt.y,166,55,p.parents.includes(id)?[[id,focus]]:p.childrenIds.includes(id)?[[focus,id]]:[]);$('graphSummary').textContent=pos.size+' people in recorded household roles';return s}
function kinship(){let ids=Ged.path(tree,focus,$('pathTarget').value),w=550,s=makeSvg(w,Math.max(180,ids.length*100+50));if(!ids.length){s.append(svgEl('text',{x:w/2,y:90,'text-anchor':'middle',fill:'#627271','font-family':'system-ui'},'No recorded family path found.'));$('graphSummary').textContent='No recorded path';return s}ids.forEach((id,i)=>{let y=60+i*100;if(i){const before=ids[i-1],a=tree.people.get(before);const term=a.parents.includes(id)?'Parent':a.childrenIds.includes(id)?'Child':'Partner role';strokeEdge(s,w/2,y-28,w/2,y-72,true);s.append(svgEl('text',{x:w/2+12,y:y-48,'font-size':11,fill:'#698178'},term))}boxNode(s,id,w/2,y,220)});$('graphSummary').textContent=(ids.length-1)+' recorded relationship steps';return s}
function renderEndpoints() {
  const depth = $('depth').value === 'all' ? Infinity : Number($('depth').value);
  const endpoints = Ged.endpoints(tree, focus, depth);
  const query = $('endpointQuery').value.trim().toLowerCase();
  const missing = Number($('endpointMissing').value);
  const matches = endpoints.filter(entry => {
    const {name, id, birthPlace} = entry.person;
    return (!missing || entry.missing === missing) &&
      [name, id, birthPlace].some(value => value.toLowerCase().includes(query));
  });
  $('graphSummary').textContent = 'Endpoints for ' + tree.people.get(focus).name;
  $('endpointCount').textContent = matches.length
    ? matches.length.toLocaleString() + ' of ' + endpoints.length.toLocaleString() + ' endpoints shown'
    : endpoints.length ? 'No endpoints match these filters.' : 'No endpoints in the selected generations.';
  const rows = matches.map(({person, generation, missing}) => {
    const row = element('tr');
    const cell = element('td');
    const button = element('button', person.name, 'personLink');
    button.onclick = () => {
      personCard(person.id);
      const heading = $('personCard').querySelector('h3');
      heading.tabIndex = -1;
      heading.focus();
    };
    const dates = [birthDisplay(person), person.death].filter(Boolean).join(' – ');
    cell.append(button, element('small', [person.id, dates].filter(Boolean).join(' · ')));
    row.append(cell, element('td', generation ? String(generation) : 'Focus'), element('td', String(missing)));
    return row;
  });
  $('endpointRows').replaceChildren(...rows);
}

$('endpointQuery').oninput = renderEndpoints;
$('endpointMissing').onchange = renderEndpoints;
$('frontierToggle').onclick = () => {
  showFrontier = !showFrontier;
  renderGraph();
};
$('showFrontier').onclick = () => {
  showFrontier = true;
  setView('pedigree');
  $('frontierToggle').focus({preventScroll:true});
};

function openBranchShortcut() {
  const params = new URLSearchParams(location.hash.slice(1));
  const root = params.get('branch');
  if (!root || !tree.people.has(root)) return false;
  focus = root;
  fillSelect('personSelect', '', focus);
  setView('branch');
  const target = params.get('ancestor');
  if (branchAncestors.some(person => person.id === target)) {
    branchTarget = target;
    fillBranchTargets();
    renderBranch();
  }
  return true;
}

function clearBranch() {
  branchTrail = [];
  branchTarget = '';
  branchAncestors = [];
  $('branchQuery').value = '';
  for (const id of ['branchTarget', 'branchTrail', 'branchPerson', 'branchStatus', 'branchParents']) {
    $(id).replaceChildren();
  }
}

function fillBranchTargets() {
  const select = $('branchTarget');
  const query = $('branchQuery').value.trim().toLowerCase();
  const placeholder = element('option', 'Explore without a target');
  placeholder.value = '';
  select.replaceChildren(placeholder);
  let matches = 0;
  for (const person of branchAncestors) {
    const label = [person.name, person.id, birthDisplay(person)].filter(Boolean).join(' · ');
    if (query && !label.toLowerCase().includes(query) && person.id !== branchTarget) continue;
    const option = element('option', label);
    option.value = person.id;
    select.append(option);
    matches++;
  }
  if (!matches && query) {
    const empty = element('option', 'No matching ancestor');
    empty.disabled = true;
    select.append(empty);
  }
  select.value = branchTarget;
}

function moveInBranch(index, parent) {
  branchTrail = branchTrail.slice(0, index + 1);
  if (parent) branchTrail.push(parent);
  renderBranch();
  $('branchPerson').focus();
}

function renderBranch() {
  if (branchTrail[0] !== focus) {
    clearBranch();
    branchTrail = [focus];
    branchAncestors = [...Ged.ancestors(tree, focus, Infinity).seen]
      .filter(id => id !== focus)
      .map(id => tree.people.get(id))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    fillBranchTargets();
  }

  const index = branchTrail.length - 1;
  const current = tree.people.get(branchTrail[index]);
  const target = tree.people.get(branchTarget);
  const trail = branchTrail.map((id, generation) => {
    const item = element('li');
    const name = tree.people.get(id).name;
    if (generation === index) {
      const label = element('span', name);
      label.setAttribute('aria-current', 'step');
      item.append(label);
    } else {
      const button = element('button', name, 'personLink');
      button.onclick = () => moveInBranch(generation);
      item.append(button);
    }
    if (generation) {
      const grade = evidenceRegister.get(id + '|' + branchTrail[generation - 1])?.grade;
      item.append(element('small', grade || 'Unassessed', 'branch-grade'));
    }
    return item;
  });
  $('branchTrail').replaceChildren(...trail);
  $('branchPerson').textContent = birthClaims.has(current.id)
    ? current.name + ' · Birth date unresolved' : current.name;

  let routes = 0;
  const parents = current.parents.filter(id => !branchTrail.includes(id)).map(id => {
    const assessment = evidenceRegister.get(id + '|' + current.id);
    const button = element('button', undefined, 'branch-parent');
    button.append(element('strong', tree.people.get(id).name),
      element('span', assessment?.grade || 'Unassessed', 'branch-grade'));
    if (target && target.id !== current.id &&
        (id === target.id || Ged.ancestors(tree, id, Infinity).seen.has(target.id))) {
      button.append(element('span', 'Toward ' + target.name, 'branch-direction'));
      routes++;
    }
    button.onclick = () => moveInBranch(index, id);
    const card = element('div');
    card.append(button);
    if (assessment?.claim_evidence) {
      card.append(claimDetails('Evidence for this link', assessment.claim_evidence));
    } else if (assessment?.rationale || assessment?.source) {
      const details = element('details');
      details.append(element('summary', 'Evidence for this link'));
      for (const value of [assessment.rationale, assessment.source].filter(Boolean)) {
        details.append(element('p', value));
      }
      card.append(details);
    }
    return card;
  });

  const status = [];
  if (target?.id === current.id) status.push('Reached ' + target.name + '.');
  else if (target && !routes) status.push('This branch does not reach ' + target.name + '.');
  if (!current.parents.length) status.push('No parents recorded.');
  else if (!parents.length) status.push('The recorded parent links return to people already in this branch.');
  else if (current.parents.length === 1) status.push('One parent recorded.');
  if (!evidenceRegister.size && parents.length) status.push('Load a matching evidence register to see link grades.');
  $('branchStatus').textContent = status.join(' ');
  $('branchStatus').hidden = !status.length;
  $('branchParents').replaceChildren(...parents);
  $('graphSummary').textContent = index ? 'Generation ' + index + ' from ' + tree.people.get(focus).name : 'Branch starting person';
  personCard(current.id);
}

$('branchQuery').oninput = fillBranchTargets;
$('branchQuery').onkeydown = event => {
  const select = $('branchTarget');
  const matches = [...select.options].filter(option => option.value && option.value !== branchTarget);
  if (event.key === 'Enter' && matches.length === 1) {
    event.preventDefault();
    branchTarget = matches[0].value;
    select.value = branchTarget;
    renderBranch();
  }
};
$('branchTarget').onchange = () => {
  branchTarget = $('branchTarget').value;
  fillBranchTargets();
  renderBranch();
};

function renderGraph() {
  if (!tree || !focus) return;
  const previous = chartViewport();
  const showEndpoints = view === 'endpoints';
  const showBranch = view === 'branch';
  const showChart = !showEndpoints && !showBranch;
  $('branchPanel').hidden = !showBranch;
  $('generationControl').hidden = showBranch;
  $('endpointPanel').hidden = !showEndpoints;
  $('chart').hidden = !showChart;
  $('chartLegend').hidden = !showChart;
  $('downloadSvg').hidden = !showChart;
  chartSvg = !showChart ? null : ({pedigree:horizontalPedigree,fan,household,path:kinship}[view])();
  $('chart').replaceChildren(...(chartSvg ? [chartSvg] : []));
  if (showEndpoints) renderEndpoints();
  $('parentTrace').hidden = view !== 'pedigree';
  $('frontierControls').hidden = view !== 'pedigree';
  $('frontierLegend').hidden = !showFrontier;
  $('frontierToggle').setAttribute('aria-pressed', String(showFrontier));
  if (showBranch) renderBranch();
  else if (view === 'pedigree') traceParents(tracedPerson);
  else personCard();
  updateChartViewport(previous);
}
function save(name,content,type){const b=new Blob([content],{type}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
$('downloadSvg').onclick = () => {
  if (!chartSvg) return;
  const copy = chartSvg.cloneNode(true);
  copy.removeAttribute('style');
  save('Nelson-chart.svg', new XMLSerializer().serializeToString(copy), 'image/svg+xml');
  toast('Chart downloaded locally — may contain private records');
};
function setMode(v){mode=v;page=0;by('.evMode').forEach(e=>e.classList.toggle('active',e.dataset.mode===v));renderEvidence()}by('.evMode').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));$('evSearch').oninput=()=>{page=0;renderEvidence()};$('prevEv').onclick=()=>{page=Math.max(0,page-1);renderEvidence()};$('nextEv').onclick=()=>{page++;renderEvidence()};
function renderEvidence(){if(!tree)return;const q=$('evSearch').value.toLowerCase(),isFlag=mode==='flags',rows=isFlag?tree.flags.filter(e=>[tree.people.get(e.parent)?.name,tree.people.get(e.child)?.name,e.parent,e.child,...e.families].join(' ').toLowerCase().includes(q)):[...tree.sources.values()].filter(s=>[s.title,s.id,s.author,s.publication,recordLines(s)].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.title.localeCompare(b.title));let pages=Math.max(1,Math.ceil(rows.length/20));page=Math.min(page,pages-1);const header=element('tr');(isFlag?['Parent','Child','Family record','Disposition']:['Source ID','Title & evidence','Attribution']).forEach(v=>header.append(element('th',v)));$('evHead').replaceChildren(header);$('evRows').replaceChildren();for(const r of rows.slice(page*20,page*20+20)){const tr=element('tr');if(isFlag){for(const id of [r.parent,r.child]){let td=element('td'),button=element('button',tree.people.get(id).name);button.onclick=()=>{setFocus(id);go('tree')};td.append(button);tr.append(td)}tr.append(element('td',r.families.join(', ')),element('td','Review — no shared or family source pointer'))}else{const td=element('td'),det=element('details');det.append(element('summary',r.title),element('pre',recordLines(r)));td.append(det);tr.append(element('td',r.id),td,element('td',[r.author,r.publication].filter(Boolean).join(' · ')||'Not recorded'))}$('evRows').append(tr)}if(!rows.length){const tr=element('tr'),td=element('td','No matching records');td.colSpan=isFlag?4:3;tr.append(td);$('evRows').append(tr)}$('evPage').textContent=rows.length+' records · Page '+(page+1)+' of '+pages;$('prevEv').disabled=page===0;$('nextEv').disabled=page>=pages-1}
$('exportDossier').onclick=()=>{if(!tree)return;const d={file:loadedName,generatedAt:new Date().toISOString(),warning:'Private local export. Citation signals are not proof and do not establish biological relationships.',people:tree.people.size,families:tree.families.size,relationships:tree.pairs.size,sources:tree.sources.size,malformedLines:tree.invalid,danglingFamilyRoles:tree.dangling,reviewSignals:tree.flags.map(e=>({...e,parentName:tree.people.get(e.parent).name,childName:tree.people.get(e.child).name})),sourceCatalog:[...tree.sources.values()].map(s=>({id:s.id,title:s.title,record:recordLines(s)}))};save('Nelson-evidence-dossier.json',JSON.stringify(d,null,2),'application/json');toast('Dossier downloaded locally — keep it private')};

function treeDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('nelson-family-viewer-local',1);req.onupgradeneeded=()=>req.result.createObjectStore('trees');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function treeStorage(action,value){const db=await treeDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('trees',action==='get'?'readonly':'readwrite'),store=tx.objectStore('trees');const req=action==='get'?store.get('current'):action==='put'?store.put(value,'current'):store.delete('current');tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}}
async function rememberTree(raw,label){try{await treeStorage('put',{raw,label,hash:gedHash,register:{schema:'nfa-evidence-v1',gedcom_sha256:gedHash,relationships:[...evidenceRegister.values()],birth_claims:Object.fromEntries(birthClaims)}});$('fileStatus').textContent+=' · remembered on this device';toast('Tree remembered in this browser')}catch(e){toast('Tree loaded, but browser storage failed')}}
async function forgetTree(){try{await treeStorage('delete')}catch(e){alert('Could not erase saved tree. Clear this site’s browser data manually.')}}
(async()=>{try{const saved=await treeStorage('get');if(saved&&!tree&&load(saved.raw,saved.label,false)){gedHash=saved.hash||'';if(saved.register&&gedHash)importRegister(saved.register);$('fileStatus').textContent+=' · restored from this device';go(view==='branch'?'tree':'overview')}}catch(e){toast('Saved tree could not be restored')}})();

function ancestryDepths(root){const memo=new Map(),visiting=new Set();let cycle=false;function walk(id){if(visiting.has(id)){cycle=true;return new Map()}if(memo.has(id))return memo.get(id);visiting.add(id);const out=new Map([[id,{min:0,max:0,count:1}]]);for(const p of tree.people.get(id)?.parents||[]){if(!tree.people.has(p))continue;for(const [a,v] of walk(p)){if(a===id)continue;const old=out.get(a);out.set(a,{min:Math.min(old?.min??Infinity,v.min+1),max:Math.max(old?.max??0,v.max+1),count:Math.min(Number.MAX_SAFE_INTEGER,(old?.count||0)+v.count)})}}visiting.delete(id);memo.set(id,out);return out}const records=walk(root);return {records,cycle,max:Math.max(0,...[...records.values()].map(v=>v.max))}}
function pedigreeParents(id, measure, width) {
  const {parents} = tree.people.get(id);
  const groups = parents.map(parent => {
    const name = tree.people.get(parent).name;
    const lines = [];
    let line = '';
    for (const word of name.trim().split(/\s+/u)) {
      const combined = line ? line + ' ' + word : word;
      if (line && measure(combined).width > width) {
        lines.push(line);
        line = '';
      }
      for (const letter of (line ? ' ' : '') + word) {
        if (line && measure(line + letter).width > width) {
          lines.push(line);
          line = '';
        }
        line += letter;
      }
    }
    if (line) lines.push(line);
    return {lines, parent, height:30 + (lines.length - 1) * 16};
  });
  const missing = 2 - parents.length;
  if (missing > 0) {
    const label = showFrontier ? (missing === 1 ? '1 parent missing' : '2 parents missing')
      : (missing === 1 ? 'Other parent unrecorded' : 'No parents recorded');
    groups.push({lines:[label], parent:null, height:24});
  }
  return {groups, missing, height:24 + groups.reduce((sum, group) => sum + group.height, 0)};
}

function horizontalPedigree() {
  const depths = ancestryDepths(focus);
  const limit = $('depth').value === 'all' ? Infinity : Number($('depth').value);
  const {levels, edges, seen} = Ged.ancestors(tree, focus, limit);
  const cardWidth = 224;
  const headerHeight = 55;
  const columnWidth = 310;
  const canvas = document.createElement('canvas').getContext('2d');
  canvas.font = '600 14px system-ui, sans-serif';
  const details = new Map();
  const heights = levels.map(level => level.reduce((total, id) => {
    const parents = pedigreeParents(id, text => canvas.measureText(text), cardWidth - 34);
    details.set(id, parents);
    return total + headerHeight + parents.height;
  }, 0));
  const w = Math.max(680, levels.length * columnWidth + 40);
  const h = Math.max(440, ...levels.map((level, index) => heights[index] + 44 + (level.length + 1) * 18));
  const s = makeSvg(w, h);
  s.setAttribute('role', 'group');
  s.setAttribute('aria-label', 'Horizontal pedigree. Select a person to trace their parents.');
  const positions = new Map();
  levels.forEach((level, generation) => {
    const x = 140 + generation * columnWidth;
    s.append(svgEl('text', {x, y:20, 'text-anchor':'middle', fill:'#71847b', 'font-size':12},
      generation ? 'GEN ' + generation : 'FOCUS'));
    const gap = (h - 44 - heights[generation]) / (level.length + 1);
    let top = 34 + gap;
    level.forEach((id, index) => {
      positions.set(id, {
        x, y:top + headerHeight / 2,
        lane:level.length > 1 ? 18 + index * 40 / (level.length - 1) : 38
      });
      top += headerHeight + details.get(id).height + gap;
    });
  });

  const lines = svgEl('g', {'aria-hidden':'true'});
  const descentLinks = new Map();
  const mode = edgeFilter.value;
  for (const {child, parent} of edges) {
    const from = positions.get(child);
    const to = positions.get(parent);
    const forward = to.x > from.x;
    const outgoing = tree.people.get(child).parents;
    const offset = (outgoing.indexOf(parent) - (outgoing.length - 1) / 2) * 10;
    const startX = from.x + cardWidth / 2;
    const endX = to.x + (forward ? -cardWidth / 2 : cardWidth / 2);
    const turnX = startX + from.lane + Math.sign(offset) * 4;
    const startY = from.y + offset;
    const d = 'M ' + startX + ' ' + startY + ' H ' + turnX + ' V ' + to.y + ' H ' + endX;
    const grade = evidenceRegister.get(parent + '|' + child)?.grade;
    const assessed = Boolean(grade && grade !== 'unknown');
    const match = mode === 'all' || (mode === 'assessed' && assessed) ||
      (mode === 'disputed' && ['disputed','rejected','unproven','provisional'].includes(grade)) ||
      (mode === 'unassessed' && !assessed);
    const tentative = showFrontier && frontierGrades.has(grade);
    const color = tentative ? '#7953a5' : relationshipColor(parent, child);
    const arrowBase = endX + (forward ? -9 : 9);
    const group = svgEl('g', {opacity:match ? 1 : .12});
    group.dataset.child = child;
    group.dataset.parent = parent;
    group.dataset.opacity = match ? '1' : '.12';
    group.append(
      svgEl('path', {d, fill:'none', stroke:'#f8faf6', 'stroke-width':9, opacity:0}),
      svgEl('path', {d, fill:'none', stroke:color, 'stroke-width':assessed ? 3 : 2,
        'stroke-dasharray':tentative || grade === 'historical pending' ? '7 4' : 'none'}),
      svgEl('polygon', {points:[endX,to.y,arrowBase,to.y-5,arrowBase,to.y+5].join(' '), fill:color}),
      svgEl('title', {}, tree.people.get(child).name + ' → parent: ' +
        tree.people.get(parent).name + ' · ' + (grade || 'Not yet assessed'))
    );
    lines.append(group);
    if (!descentLinks.has(parent)) descentLinks.set(parent, []);
    descentLinks.get(parent).push([parent, child]);
  }
  s.append(lines);

  for (const [id, {x, y}] of positions) {
    const node = svgEl('g', {role:'group','aria-label':tree.people.get(id).name});
    const header = boxNode(node, id, x, y, cardWidth, headerHeight, descentLinks.get(id) || [], traceParents);
    header.setAttribute('aria-pressed', 'false');
    const {groups, missing, height} = details.get(id);
    const left = x - cardWidth / 2;
    const panelTop = y + headerHeight / 2 - 1;
    const frontier = showFrontier && missing > 0;
    node.dataset.person = id;
    const parentNames = tree.people.get(id).parents.map(parent => tree.people.get(parent).name);
    const accessibleParents = parentNames.length ? 'Recorded parents: ' + parentNames.join(', ') : 'No parents recorded';
    header.setAttribute('aria-label', tree.people.get(id).name + ' · ' + accessibleParents +
      (missing === 1 ? ' · one parent unrecorded' : ''));
    const panel = svgEl('g');
    panel.append(svgEl('rect', {x:left,y:panelTop,width:cardWidth,height,rx:7,
      fill:frontier ? '#fff6df' : '#fff', stroke:frontier ? '#a97722' : '#a5b5ad'}));
    panel.append(svgEl('text', {x:left+11,y:panelTop+14,fill:'#455d54',
      'font-family':'system-ui, sans-serif','font-size':10,'font-weight':700}, 'Recorded parents'));
    let rowTop = panelTop + 20;
    for (const group of groups) {
      const {parent} = group;
      const name = parent ? tree.people.get(parent).name : '';
      const row = parent ? svgEl('a', {href:'#chart', class:'pedigree-parent-link', 'aria-label':name}) : svgEl('g');
      if (parent) {
        row.addEventListener('click', event => {
          event.preventDefault();
          followPedigreeParent(parent);
        });
        row.append(svgEl('rect', {x:left+4,y:rowTop,width:cardWidth-8,height:group.height,rx:4,
          fill:'transparent'}));
      }
      group.lines.forEach((line, index) => row.append(svgEl('text', {
        x:left+11, y:rowTop+19+index*16,
        fill:parent ? '#175244' : (frontier ? '#62450f' : '#52635d'),
        'font-family':'system-ui, sans-serif', 'font-size':14, 'font-weight':600,
        'text-decoration':parent ? 'underline' : 'none'
      }, line)));
      panel.append(row);
      rowTop += group.height;
    }
    node.append(panel);
    node.append(svgEl('rect', {x:left-4,y:y-31,width:cardWidth+8,height:62+height,rx:10,fill:'none',
      stroke:'#143e33','stroke-width':4,opacity:0,'pointer-events':'none'}));
    s.append(node);
    const grade = explicitEvidenceGrade(tree.people.get(id));
    if (grade.label !== 'unassessed') s.append(svgEl('text', {x:x+cardWidth/2-5,y:y+23,'text-anchor':'end',
      'font-size':8,fill:grade.color,'pointer-events':'none'},grade.label.toUpperCase()));
    const depth = depths.records.get(id);
    if (depth) s.append(svgEl('text', {x:left+5,y:y+23,'font-size':8,fill:'#aebeb6','pointer-events':'none'},
      'G' + depth.min + (depth.max !== depth.min ? '–' + depth.max : '') +
      (depth.count > 1 ? ' · ' + depth.count + ' paths' : '')));
  }

  $('graphSummary').textContent = tree.people.get(focus).name + ' · ' + loadedName + ' · ' +
    seen.size + ' displayed people · ' + (levels.length - 1) + ' shortest-path columns · ' +
    (depths.cycle ? 'cycle detected; depth unreliable' : depths.max + ' maximum recorded links');
  s.style.maxWidth = 'none';
  s.style.display = 'block';
  s.dataset.pedigreeRoot = focus;
  return s;
}

function revealPedigreeNode(node) {
  const chart = $('chart');
  const frame = chart.getBoundingClientRect();
  const person = node.getBoundingClientRect();
  chart.scrollLeft += person.left + person.width / 2 - (frame.left + chart.clientWidth / 2);
  chart.scrollTop += person.top + person.height / 2 - (frame.top + chart.clientHeight / 2);
}

function followPedigreeParent(parent) {
  let node = [...chartSvg.querySelectorAll('[data-person]')].find(card => card.dataset.person === parent);
  if (!node) {
    setFocus(parent);
    node = chartSvg.querySelector('[data-person]');
  }
  traceParents(parent, true);
  node?.firstElementChild.focus({preventScroll:true});
}

function traceParents(id, reveal = false) {
  const nodes = [...chartSvg.querySelectorAll('[data-person]')];
  const selected = nodes.find(node => node.dataset.person === id);
  tracedPerson = selected ? id : null;
  const parents = tracedPerson ? tree.people.get(tracedPerson).parents : [];
  const visibleParents = new Set();
  for (const line of chartSvg.querySelectorAll('[data-child]')) {
    const isParentLink = line.dataset.child === tracedPerson;
    line.setAttribute('opacity', isParentLink ? 1 : tracedPerson ? .16 * Number(line.dataset.opacity) : line.dataset.opacity);
    line.firstElementChild.setAttribute('opacity', isParentLink ? 1 : 0);
    if (isParentLink) {
      visibleParents.add(line.dataset.parent);
      line.parentNode.append(line);
    }
  }
  for (const node of nodes) {
    const isSelected = node === selected;
    const isParent = visibleParents.has(node.dataset.person);
    node.firstElementChild.setAttribute('aria-pressed', String(isSelected));
    node.lastElementChild.setAttribute('opacity', isSelected || isParent ? 1 : 0);
    node.lastElementChild.setAttribute('stroke-dasharray', isSelected ? 'none' : '5 3');
  }

  const status = $('traceStatus');
  const list = $('traceParents');
  const actions = $('traceActions');
  list.replaceChildren();
  actions.hidden = !tracedPerson;
  if (!tracedPerson) {
    status.textContent = 'Tap a parent’s name to follow that branch. Tap the card heading to highlight its parent links.';
    personCard();
    return;
  }

  const name = tree.people.get(tracedPerson).name;
  status.textContent = parents.length ? 'Recorded parents of ' + name : 'No recorded parents for ' + name;
  for (const parent of parents) {
    const button = element('button', tree.people.get(parent).name, 'btn secondary');
    button.type = 'button';
    if (!visibleParents.has(parent)) button.textContent += ' · beyond chart depth';
    button.onclick = () => followPedigreeParent(parent);
    list.append(button);
  }
  personCard(tracedPerson);
  if (reveal && selected) revealPedigreeNode(selected);
}

$('traceCenter').onclick = () => setFocus(tracedPerson);
$('traceClear').onclick = () => traceParents(null);
const chart = $('chart');
const zoomBar = element('div', undefined, 'chartControls');
zoomBar.setAttribute('role', 'group');
zoomBar.setAttribute('aria-label', 'Chart zoom');
const zoomLabel = element('output', '100%', 'zoomLevel');
zoomLabel.setAttribute('aria-label', 'Zoom level');
const edgeFilter = element('select');
edgeFilter.setAttribute('aria-label', 'Relationship evidence filter');
for (const [value, text] of [['all','All relationships'], ['assessed','Assessed relationships'],
  ['disputed','Needs review'], ['unassessed','Not yet assessed']]) {
  const option = element('option', text);
  option.value = value;
  edgeFilter.append(option);
}
edgeFilter.onchange = () => renderGraph();

let zoom = 1;
let zoomMode = 'read';
let viewportKey;
let readingAnchor;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const graphPanel = chart.closest('.graphPanel');
const expandedChart = element('dialog', undefined, 'expandedChart');
expandedChart.setAttribute('aria-label', 'Expanded genealogy chart');
document.body.append(expandedChart);

function chartCenter() {
  const frame = chart.getBoundingClientRect();
  return {x:frame.left + chart.clientWidth / 2, y:frame.top + chart.clientHeight / 2};
}

function chartViewport(point = chartCenter()) {
  if (!chartSvg?.dataset.fullWidth || !chart.clientWidth) return null;
  const drawing = chartSvg.getBoundingClientRect();
  return {
    x:clamp((point.x - drawing.left) / drawing.width, 0, 1),
    y:clamp((point.y - drawing.top) / drawing.height, 0, 1)
  };
}

function moveChartTo(anchor, point = chartCenter()) {
  const drawing = chartSvg.getBoundingClientRect();
  chart.scrollLeft += drawing.left + drawing.width * anchor.x - point.x;
  chart.scrollTop += drawing.top + drawing.height * anchor.y - point.y;
}

function applyZoom(scale, anchor, point) {
  const width = Number(chartSvg.dataset.fullWidth);
  const height = Number(chartSvg.dataset.fullHeight);
  zoom = clamp(scale, .0001, 3);
  chartSvg.style.width = width * zoom + 'px';
  chartSvg.style.height = height * zoom + 'px';
  chartSvg.style.marginTop = Math.max(0, (chart.clientHeight - height * zoom) / 2) + 'px';
  zoomLabel.textContent = (zoom * 100).toLocaleString(undefined,
    {maximumFractionDigits:zoom < .1 ? 1 : 0}) + '%';
  if (anchor) moveChartTo(anchor, point);
  fitButton.setAttribute('aria-pressed', String(zoomMode === 'fit'));
  readButton.setAttribute('aria-pressed', String(zoomMode === 'read'));
}

function scaleForScreen(anchor) {
  if (!chartSvg?.dataset.fullWidth || !chart.clientWidth || !chart.clientHeight) return;
  if (zoomMode === 'fit') {
    const fit = Math.min(chart.clientWidth / Number(chartSvg.dataset.fullWidth),
      chart.clientHeight / Number(chartSvg.dataset.fullHeight), 1);
    applyZoom(fit, {x:.5,y:.5});
  } else if (zoomMode === 'read') {
    applyZoom(clamp(chart.clientWidth / 280, .85, 1.25), anchor);
  } else {
    applyZoom(zoom, anchor);
  }
}

function adjustZoom(factor) {
  const anchor = chartViewport();
  zoomMode = 'manual';
  applyZoom(zoom * factor, anchor);
}

const touchPointers = new Map();
let pinch;
let suppressTouchClickUntil = 0;

function pointerPosition(event) {
  return {x:event.clientX, y:event.clientY};
}

function pinchGeometry(a, b) {
  return {
    distance:Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    midpoint:{x:(a.x + b.x) / 2, y:(a.y + b.y) / 2}
  };
}

function resetPinch() {
  const pointers = [...touchPointers.values()];
  const first = pointers.find(pointer => pointer.inPanel);
  const second = pointers.find(pointer => pointer !== first);
  pinch = null;
  if (!first || !second) return;
  const {distance, midpoint} = pinchGeometry(first.position, second.position);
  first.consumed = true;
  second.consumed = true;
  pinch = {first, second, distance, zoom, anchor:chartViewport(midpoint)};
}

window.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !chartSvg?.dataset.fullWidth) return;
  if (!touchPointers.size) suppressTouchClickUntil = 0;
  const point = pointerPosition(event);
  touchPointers.set(event.pointerId, {
    position:point,
    panFrom:point,
    inPanel:graphPanel.contains(event.target),
    inChart:chart.contains(event.target),
    consumed:false
  });
  resetPinch();
}, {capture:true});

window.addEventListener('pointermove', event => {
  const pointer = touchPointers.get(event.pointerId);
  if (!pointer) return;
  const point = pointerPosition(event);
  pointer.position = point;
  if (pinch) {
    if (pointer !== pinch.first && pointer !== pinch.second) return;
    const {distance, midpoint} = pinchGeometry(pinch.first.position, pinch.second.position);
    zoomMode = 'manual';
    applyZoom(pinch.zoom * distance / pinch.distance, pinch.anchor, midpoint);
  } else if (pointer.inChart) {
    const dx = pointer.panFrom.x - point.x;
    const dy = pointer.panFrom.y - point.y;
    if (!pointer.consumed && Math.hypot(dx, dy) < 7) return;
    pointer.consumed = true;
    chart.scrollLeft += dx;
    chart.scrollTop += dy;
    pointer.panFrom = point;
  }
}, {capture:true});

function releaseTouchPointer(event) {
  const pointer = touchPointers.get(event.pointerId);
  if (!pointer) return;
  if (pointer.consumed) suppressTouchClickUntil = performance.now() + 400;
  touchPointers.delete(event.pointerId);
  for (const remaining of touchPointers.values()) remaining.panFrom = remaining.position;
  resetPinch();
}

window.addEventListener('pointerup', releaseTouchPointer, {capture:true});
window.addEventListener('pointercancel', releaseTouchPointer, {capture:true});

graphPanel.addEventListener('click', event => {
  const fromTouch = event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents;
  if (fromTouch && performance.now() < suppressTouchClickUntil) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, {capture:true});

function keepPinchInChart(event) {
  if (!chartSvg?.dataset.fullWidth || event.touches.length < 2) return;
  if (Array.from(event.touches).some(touch => graphPanel.contains(touch.target))) {
    event.preventDefault();
  }
}

// Cancel browser-level pinching before the browser takes over the contact stream.
window.addEventListener('touchstart', keepPinchInChart, {capture:true, passive:false});
window.addEventListener('touchmove', keepPinchInChart, {capture:true, passive:false});

for (const type of ['gesturestart', 'gesturechange']) {
  graphPanel.addEventListener(type, event => {
    if (chartSvg?.dataset.fullWidth) event.preventDefault();
  });
}

graphPanel.addEventListener('wheel', event => {
  if (!event.ctrlKey || !chartSvg?.dataset.fullWidth) return;
  event.preventDefault();
  const point = pointerPosition(event);
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? chart.clientHeight : 1;
  zoomMode = 'manual';
  applyZoom(zoom * Math.exp(-event.deltaY * unit * .004), chartViewport(point), point);
}, {passive:false});

function chartButton(label, title, action) {
  const button = element('button', label, 'btn secondary');
  button.type = 'button';
  button.title = title;
  button.onclick = action;
  return button;
}

const less = chartButton('−', 'Zoom out', () => adjustZoom(1 / 1.25));
less.setAttribute('aria-label', 'Zoom out');
const more = chartButton('+', 'Zoom in', () => adjustZoom(1.25));
more.setAttribute('aria-label', 'Zoom in');
const fitButton = chartButton('Fit', 'Fit the whole chart on screen', () => {
  if (zoomMode !== 'fit') readingAnchor = chartViewport();
  zoomMode = 'fit';
  scaleForScreen();
});
const readButton = chartButton('Read', 'Return to readable text size', () => {
  const anchor = (zoomMode === 'fit' && readingAnchor) || chartViewport();
  zoomMode = 'read';
  scaleForScreen(anchor);
});
let panelLocation;
const expandButton = chartButton('Expand', 'Use the available screen for the chart', () => {
  if (expandedChart.open) {
    closeExpandedChart();
    return;
  }
  const anchor = chartViewport();
  panelLocation = graphPanel.parentNode;
  expandedChart.append(graphPanel);
  expandedChart.showModal();
  expandButton.textContent = 'Done';
  expandButton.setAttribute('aria-pressed', 'true');
  scaleForScreen(anchor);
  expandButton.focus({preventScroll:true});
});
expandButton.setAttribute('aria-pressed', 'false');
function closeExpandedChart() {
  const anchor = chartViewport();
  expandedChart.close();
  panelLocation.prepend(graphPanel);
  expandButton.textContent = 'Expand';
  expandButton.setAttribute('aria-pressed', 'false');
  scaleForScreen(anchor);
  expandButton.focus({preventScroll:true});
}
expandedChart.addEventListener('cancel', event => {
  event.preventDefault();
  closeExpandedChart();
});
const touchHint = element('span', 'Pinch to zoom · Drag with one finger to move', 'chartTouchHint');
zoomBar.append(less, zoomLabel, more, fitButton, readButton, expandButton, edgeFilter, touchHint);
$('frontierControls').before(zoomBar);

function updateChartViewport(previous) {
  pinch = null;
  touchPointers.clear();
  const scalable = Boolean(chartSvg?.dataset.fullWidth);
  zoomBar.hidden = !scalable;
  chart.classList.toggle('scalableChart', scalable);
  graphPanel.classList.toggle('hasScalableChart', scalable);
  if (!scalable || !chart.clientWidth) {
    viewportKey = null;
    return;
  }
  const key = view + '|' + focus;
  const sameChart = key === viewportKey && previous;
  if (!sameChart) {
    zoomMode = view === 'pedigree' ? 'read' : 'fit';
    readingAnchor = null;
  }
  viewportKey = key;
  scaleForScreen(sameChart || null);
  if (!sameChart && view === 'pedigree') revealPedigreeNode(chartSvg.querySelector('[data-person]'));
}

new ResizeObserver(() => {
  if (!chart.clientWidth || !chartSvg?.dataset.fullWidth) return;
  if (!viewportKey) updateChartViewport(null);
  else scaleForScreen(chartViewport());
}).observe(chart);

const evidencePalette={'verified':'#258653','accepted baseline':'#548773','documented':'#258653','strongly supported':'#2469a1','supported':'#438c91','qualified':'#9b7027','likely':'#926511','candidate':'#7953a5','disputed':'#a45a16','unassessed':'#65736f'};
function explicitEvidenceGrade(record){const tags=(record?.children||[]).filter(n=>n.tag==='_NFA_IDENTITY_STATUS');const values=[...new Set(tags.map(n=>n.value.trim().toLowerCase()))];const label=values.length===1&&Object.prototype.hasOwnProperty.call(evidencePalette,values[0])?values[0]:'unassessed';return {label,color:evidencePalette[label]}}

function radialAncestry(){const limit=Number($('depth').value)||Infinity,levels=[[focus]],seen=new Set([focus]),edges=[];for(let g=0;g<levels.length&&g<limit;g++){const next=[];for(const id of levels[g])for(const p of tree.people.get(id)?.parents||[]){if(!tree.people.has(p))continue;edges.push([id,p]);if(!seen.has(p)){seen.add(p);next.push(p)}}if(next.length)levels.push(next)}const step=Math.max(180,...levels.map((l,g)=>g?l.length*180/(2*Math.PI*g):0)),R=step*(levels.length-1)+120,w=2*R,s=makeSvg(w,w),pos=new Map();levels.forEach((l,g)=>{if(g)s.append(svgEl('circle',{cx:R,cy:R,r:g*step,fill:'none',stroke:'#a8c0af','stroke-opacity':.45}));l.forEach((id,i)=>{const a=2*Math.PI*i/l.length-Math.PI/2;pos.set(id,{x:R+g*step*Math.cos(a),y:R+g*step*Math.sin(a)})})});for(const [c,p] of edges){const a=pos.get(c),b=pos.get(p);const grade=evidenceRegister.get(p+'|'+c)?.grade,mode=edgeFilter.value,match=mode==='all'||(mode==='assessed'&&grade&&grade!=='unknown')||(mode==='disputed'&&['disputed','rejected','unproven','provisional','historical pending'].includes(grade))||(mode==='unassessed'&&(!grade||grade==='unknown'));const line=svgEl('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:relationshipColor(p,c),'stroke-width':grade&&grade!=='unknown'?8:2,'stroke-dasharray':grade==='historical pending'?'14 8':'none',opacity:match?1:.12});line.append(svgEl('title',{},tree.people.get(p).name+' → '+tree.people.get(c).name+': '+(grade||'Not yet assessed')));s.append(line)}for(const [id,p] of pos)boxNode(s,id,p.x,p.y,166,55,edges.filter(([c,a])=>a===id).map(([c,a])=>[a,c]));$('graphSummary').textContent=seen.size+' unique people · '+(levels.length-1)+' generations · radial view, shared ancestors merged';return s}

function relationshipColor(p,c){const a=evidenceRegister.get(p+'|'+c);return ({'documented':'#258653','strongly supported':'#2469a1','provisional':'#b78a28','disputed':'#b85d35','rejected':'#b52c40','unproven':'#7953a5','historical pending':'#7953a5','unknown':'#87918d'})[a?.grade]||'#87918d'}

const evidenceInput=element('input');evidenceInput.type='file';evidenceInput.accept='.json';evidenceInput.hidden=true;document.body.append(evidenceInput);
const panel=element('section'), evidenceButton=element('button','Open private evidence register','btn secondary'), packageButton=element('button','Open ZIP release','btn secondary'), status=element('p','No assessment register loaded'), filter=element('select'), results=element('div');
for(const g of ['all','accepted baseline','documented','strongly supported','supported','qualified','historical pending','provisional','disputed','unproven','unknown','rejected']){const o=element('option',g);o.value=g;filter.append(o)}
panel.append(element('h3','Relationship assessments'),evidenceButton,packageButton,status,filter,results);$('evidenceWorkspace').before(panel);
const packageInput=element('input');packageInput.type='file';packageInput.accept='.zip';packageInput.hidden=true;document.body.append(packageInput);
evidenceButton.onclick=()=>evidenceInput.click();packageButton.onclick=()=>packageInput.click();
function refreshAssessments(){status.textContent=evidenceRegister.size+' assessed / '+(tree?.pairs.size||0)+' recorded relationships';results.replaceChildren();const counts={};for(const a of evidenceRegister.values())counts[a.grade]=(counts[a.grade]||0)+1;results.append(element('p',Object.entries(counts).map(([g,n])=>g+': '+n).join(' · ')));for(const a of evidenceRegister.values()){if(filter.value!=='all'&&a.grade!==filter.value)continue;const d=element('details');d.append(element('summary',(tree.people.get(a.parent)?.name||a.parent)+' → '+(tree.people.get(a.child)?.name||a.child)+' · '+a.grade),element('p',a.rationale),element('p',a.source));if(a.historical_entries?.length)d.append(element('p','Historical evidence (not yet reconciled): '+a.historical_entries.map(h=>[h.legacy_grade,h.origin,h.rationale||h.notes].filter(Boolean).join(' — ')).join(' | ')));results.append(d)}}
filter.onchange=refreshAssessments;
async function hashBytes(buf){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),b=>b.toString(16).padStart(2,'0')).join('')}
function birthDisplay(person) {
  return birthClaims.has(person.id) ? 'Birth date unresolved' : person.birth;
}

function claimDetails(label, claim) {
  const details = element('details');
  details.append(element('summary', label));
  for (const citation of claim.evidence) {
    details.append(element('p', citation.title + ' · ' + citation.locator));
    details.append(element('p', citation.reading + ' · ' + citation.relation));
  }
  return details;
}

function validClaim(claim) {
  return typeof claim?.case_id === 'string' && Array.isArray(claim.evidence) &&
    claim.evidence.length > 0 && claim.evidence.every(citation =>
      tree.sources.has(citation?.source_id) &&
      ['title', 'locator', 'reading'].every(key => typeof citation[key] === 'string') &&
      ['supports', 'contradicts', 'context'].includes(citation.relation));
}

function importRegister(data){if(!tree||!gedHash||data.schema!=='nfa-evidence-v1'||data.gedcom_sha256!==gedHash||!Array.isArray(data.relationships))throw Error('Register does not match loaded GEDCOM');const next=new Map();for(const a of data.relationships){if(!tree.people.get(a.child)?.parents.includes(a.parent)||typeof a.grade!=='string')throw Error('Invalid relationship');const k=a.parent+'|'+a.child;if(next.has(k))throw Error('Duplicate assessment');if(a.claim_evidence && (!validClaim(a.claim_evidence) || !tree.pairs.get(k)?.families.includes(a.claim_evidence.family)))throw Error('Invalid parentage evidence');next.set(k,{...a,grade:a.grade.toLowerCase()==='unknown'&&a.historical_entries?.length?'historical pending':a.grade.toLowerCase()})}const births=new Map(Object.entries(data.birth_claims??{}));for(const [id,claim] of births){if(!tree.people.has(id)||claim?.status!=='unresolved'||!validClaim(claim))throw Error('Invalid birth-date evidence');}evidenceRegister=next;birthClaims=births;fillSelect('personSelect',$('personQuery').value,focus);fillSelect('pathTarget',$('pathQuery').value,$('pathTarget').value);if(view==='branch')fillBranchTargets();refreshAssessments();renderGraph();toast(next.size+' assessments loaded')}
evidenceInput.onchange=async()=>{try{importRegister(JSON.parse(await evidenceInput.files[0].text()))}catch(e){toast(e.message)}finally{evidenceInput.value=''}};
async function unzip(buf){const v=new DataView(buf),u=new Uint8Array(buf),out=new Map();let end=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break}if(end<0)throw Error('Invalid ZIP');let p=v.getUint32(end+16,true),n=v.getUint16(end+10,true);if(n>1000)throw Error('Too many ZIP entries');for(let i=0;i<n;i++){if(v.getUint32(p,true)!==0x02014b50)throw Error('Invalid ZIP directory');const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),plain=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true),name=new TextDecoder().decode(u.slice(p+46,p+46+nl));p+=46+nl+xl+cl;if(!/\.(ged|json)$/i.test(name))continue;if(plain>30000000||v.getUint32(off,true)!==0x04034b50)throw Error('Unsupported ZIP entry');const start=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true),bytes=u.slice(start,start+size);let data;if(method===0)data=bytes;else if(method===8)data=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else throw Error('Unsupported ZIP compression');if(data.length!==plain)throw Error('ZIP size mismatch');out.set(name,data)}return out}
async function openPackage(file){const files=await unzip(await file.arrayBuffer()),ged=[...files].filter(([n])=>/\.ged$/i.test(n));if(ged.length!==1)throw Error('ZIP must contain exactly one GEDCOM');const [name,bytes]=ged[0],hash=await hashBytes(bytes),raw=new TextDecoder().decode(bytes);const registers=[...files].filter(([n])=>/\.json$/i.test(n)).map(([,b])=>JSON.parse(new TextDecoder().decode(b))).filter(d=>d.schema==='nfa-evidence-v1');if(registers.length>1)throw Error('Multiple registers');if(registers.length&&registers[0].gedcom_sha256!==hash)throw Error('ZIP register checksum mismatch');if(load(raw,name,false)){gedHash=hash;if(registers.length)importRegister(registers[0]);if(confirm('Remember this private archive and evidence in this browser? Anyone using this browser profile may access it.'))await rememberTree(raw,name);else await forgetTree();refreshAssessments();go(view==='branch'?'tree':'evidence')}}
packageInput.onchange=async()=>{try{await openPackage(packageInput.files[0])}catch(e){toast(e.message)}finally{packageInput.value=''}};
