/* GEDCOM lineage-linked parser. No network or persistence. */
(function(root){
const key = /^@[^@]+@$/;
function parse(text) {
  const records=[], stack=[]; let invalid=0;
  for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
    if(!line.trim()) continue;
    const m=line.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/);
    if(!m){invalid++;continue}
    const n={level:+m[1],id:m[2]||null,tag:m[3],value:m[4]||'',children:[]};
    if(n.level===0){records.push(n);stack.length=0;stack[0]=n}
    else if(stack[n.level-1]) {stack[n.level-1].children.push(n);stack.length=n.level;stack[n.level]=n}
    else invalid++;
  }
  const field=(n,t)=>n?.children.find(c=>c.tag===t), fields=(n,t)=>n?.children.filter(c=>c.tag===t)||[];
  const value=n=>n?n.value+n.children.filter(c=>c.tag==='CONT'||c.tag==='CONC').map(c=>(c.tag==='CONT'?'\n':'')+value(c)).join(''):'';
  const displayName=n=>value(field(n,'NAME')).replace(/\//g,'').trim()||n.id;
  const sourceIds=n=>{const set=new Set(),stack=[n];while(stack.length){const x=stack.pop();if(x.tag==='SOUR'&&key.test(x.value)&&map.get(x.value)?.tag==='SOUR')set.add(x.value);stack.push(...x.children)}return set};
  const map=new Map(records.filter(n=>n.id).map(n=>[n.id,n]));
  const people=new Map(),families=new Map(),sources=new Map(),notes=new Map();
  for(const n of records){
    if(n.tag==='INDI'&&n.id)people.set(n.id,{...n,name:displayName(n),birth:value(field(field(n,'BIRT'),'DATE')),death:value(field(field(n,'DEAT'),'DATE')),birthPlace:value(field(field(n,'BIRT'),'PLAC')),cites:sourceIds(n),parents:[],childrenIds:[],spouses:[],familyIds:[]});
    if(n.tag==='FAM'&&n.id)families.set(n.id,{...n,parents:[...fields(n,'HUSB'),...fields(n,'WIFE')].map(c=>c.value),childrenIds:fields(n,'CHIL').map(c=>c.value),cites:sourceIds(n)});
    if(n.tag==='SOUR'&&n.id)sources.set(n.id,{...n,title:value(field(n,'TITL'))||n.id,author:value(field(n,'AUTH')),publication:value(field(n,'PUBL'))});
    if(n.tag==='NOTE'&&n.id)notes.set(n.id,n);
  }
  if(!people.size)throw new Error('No individual records found. Choose a lineage-linked GEDCOM file.');
  const pairs=new Map(), flags=[];
  const push=(array,x)=>{if(!array.includes(x))array.push(x)};
  let dangling=0;
  for(const f of families.values()){
    const parents=f.parents.filter(id=>people.has(id)),children=f.childrenIds.filter(id=>people.has(id));
    dangling+=f.parents.length-parents.length+f.childrenIds.length-children.length;
    for(const id of [...parents,...children])push(people.get(id).familyIds,f.id);
    for(const p of parents)for(const q of parents)if(p!==q)push(people.get(p).spouses,q);
    for(const c of children)for(const p of parents){
      push(people.get(c).parents,p);push(people.get(p).childrenIds,c);
      const k=p+'|'+c, shared=[...people.get(p).cites].some(v=>people.get(c).cites.has(v));
      const current=pairs.get(k)||{parent:p,child:c,families:[],signal:false};
      push(current.families,f.id);current.signal ||=shared||f.cites.size>0;pairs.set(k,current);
    }
  }
  for(const e of pairs.values())if(!e.signal)flags.push(e);
  return {people,families,sources,notes,map,pairs,flags,invalid,dangling,records,field,fields,value,sourceIds};
}
function ancestors(tree,focus,depth){const levels=[[focus]],edges=[],seen=new Set([focus]);for(let i=0;i<depth;i++){const next=[];for(const id of levels[i])for(const p of tree.people.get(id)?.parents||[]){edges.push({child:id,parent:p,signal:tree.pairs.get(p+'|'+id)?.signal});if(!seen.has(p)){seen.add(p);next.push(p)}}if(!next.length)break;levels.push(next)}return{levels,edges,seen}}
function path(tree,a,b){if(!tree.people.has(a)||!tree.people.has(b))return[];const q=[a],back=new Map([[a,null]]);for(let i=0;i<q.length;i++){const id=q[i];if(id===b){const res=[];for(let cur=id;cur!==null;cur=back.get(cur))res.push(cur);return res.reverse()}const p=tree.people.get(id);for(const n of [...p.parents,...p.childrenIds,...p.spouses])if(!back.has(n)){back.set(n,id);q.push(n)}}return[]}
function endpoints(tree, focus, depth = Infinity) {
  if (!tree.people.has(focus)) return [];
  const {levels} = ancestors(tree, focus, depth);
  const results = [];
  for (const [generation, ids] of levels.entries()) {
    for (const id of ids) {
      const person = tree.people.get(id);
      const missing = 2 - person.parents.length;
      if (missing > 0) results.push({person, generation, missing});
    }
  }
  return results.sort((a, b) => a.generation - b.generation ||
    a.person.name.localeCompare(b.person.name) ||
    a.person.id.localeCompare(b.person.id));
}
const api={parse,ancestors,endpoints,path};if(typeof module!=='undefined')module.exports=api;else root.Ged=api;
})(typeof window!=='undefined'?window:globalThis);
