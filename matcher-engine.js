(function(root){
 'use strict';
 const ROLES={
  urban:{label:'Urban planning & local pilots',terms:['urban','city','cities','municipal','municipalities','planning','spatial','neighbourhood','neighborhood']},
  environment:{label:'Environment & biodiversity',terms:['environment','environmental','biodiversity','ecosystem','ecosystems','nature','ecological','restoration','green']},
  energy:{label:'Energy & climate technology',terms:['energy','renewable','renewables','climate','carbon','decarbonisation','decarbonization','emissions','electricity']},
  policy:{label:'Policy & social inclusion',terms:['policy','policies','governance','inclusion','inequality','inequalities','gender','welfare','social','equity']},
  survey:{label:'Surveys & behavioural research',terms:['survey','surveys','behaviour','behavioural','behavior','behavioral','experiment','experiments','perception','perceptions','citizen','citizens']},
  digital:{label:'Data & digital methods',terms:['data','digital','algorithm','algorithms','modelling','modeling','machine','artificial','intelligence','analytics']},
  health:{label:'Health & clinical research',terms:['health','healthcare','clinical','medical','patient','patients','disease','hospital','hospitals','epidemiology']},
  finance:{label:'Finance & economic evaluation',terms:['finance','financial','economic','economics','investment','investments','cost','costs','evaluation','funding']}
 };
 const WEIGHT_PRESETS=Object.freeze({
  baseline:Object.freeze({label:'Original baseline',idea:60,gaps:30,profile:10}),
  balanced:Object.freeze({label:'Experimental balanced',idea:43,gaps:43,profile:14})
 });
 function getWeighting(id,hasCapabilities=true){
  const key=Object.prototype.hasOwnProperty.call(WEIGHT_PRESETS,id)?id:'baseline',p=WEIGHT_PRESETS[key];
  const weights=hasCapabilities?{idea:p.idea,gaps:p.gaps,profile:p.profile}:key==='baseline'?{idea:80,gaps:0,profile:20}:{idea:100*p.idea/(p.idea+p.profile),gaps:0,profile:100*p.profile/(p.idea+p.profile)};
  return {id:key,label:p.label,weights,version:'2026-12-02'};
 }
 // Exact three-factor interventional Shapley values for the fixed, additive score.
 // Missing features take the candidate-background means. Retrieval/evidence is held fixed.
 function explainShapley(features,weights,background){
  const keys=['idea','gaps','profile'];
  function value(mask){return keys.reduce((sum,key,i)=>sum+weights[key]*((mask&(1<<i))?features[key]:background[key]),0);}
  const values=Array.from({length:8},(_,mask)=>value(mask)),contributions={};
  for(let i=0;i<3;i++){let phi=0;for(let mask=0;mask<8;mask++){if(mask&(1<<i))continue;const count=((mask&1)?1:0)+((mask&2)?1:0)+((mask&4)?1:0);phi+=(count===1?1/6:1/3)*(values[mask|(1<<i)]-values[mask]);}contributions[keys[i]]=phi;}
  return {method:'Exact interventional Shapley for the additive three-factor ranker',baseValue:values[0],contributions,prediction:values[7],referenceFeatures:{...background},referenceDefinition:'Mean feature values across all organisations passing this search’s retrieval, evidence and filters; not only displayed results.',scope:'Explains the unrounded weighted score with evidence held fixed, not topic-model internals, retrieval exclusions or causal suitability.'};
 }
 function normalise(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
 function terms(s,stop){return [...new Set((normalise(s).match(/[a-z]{3,}/g)||[]).filter(t=>!stop.has(t)))];}
 function createEngine(data){
  let semanticModel=null;
  const setSemanticModel=model=>{semanticModel=model;};
  const stop=new Set(data.stopWords), N=data.projects.length;
  const variants=t=>[t,...(t.endsWith('ies')?[t.slice(0,-3)+'y']:t.endsWith('s')&&t.length>4?[t.slice(0,-1)]:[t+'s'])].filter(x=>Object.prototype.hasOwnProperty.call(data.index,x));
  const postingCache=new Map();
  function posting(term){if(!postingCache.has(term))postingCache.set(term,[...new Set(variants(term).flatMap(v=>data.index[v]))]);return postingCache.get(term);}
  function groupMatch(key,project){return ROLES[key]?.terms.some(t=>variants(t).some(v=>data.index[v].includes(project)))||false;}
  const roleSets=Object.fromEntries(Object.keys(ROLES).map(key=>[key,new Set(ROLES[key].terms.flatMap(posting))]));
  function search(options){
   const semantic=options.retrievalMode==='semantic';
   if(semantic&&!semanticModel)throw new Error('The semantic model must be loaded before searching.');
   const queryTerms=terms(options.idea,stop),semanticQuery=semantic?semanticModel.similarities(options.idea):null,recognised=semantic?semanticQuery.recognised:queryTerms.filter(t=>posting(t).length);
   if(!queryTerms.length)return {results:[],reason:'Describe your project idea using a few specific research terms.',recognised:[]};
   if(!recognised.length||(semantic&&!semanticQuery.norm))return {results:[],reason:'No project evidence matches these terms. Try a more specific English research description.',recognised:[]};
   const researcher=data.researchers.find(r=>r.id===options.researcher), profileTerms=options.researcher==='custom'?terms(String(options.profileExpertise||'').slice(0,1500),stop):researcher?terms(researcher.keywords.join(' '),stop):[];
   const weights=queryTerms.map(t=>Math.log(1+(N+1)/(posting(t).length+1))), denominator=weights.reduce((s,w)=>s+w,0);
   const matches=new Map();
   queryTerms.forEach((t,i)=>posting(t).forEach(pi=>{if(!matches.has(pi))matches.set(pi,{value:0,terms:[]});matches.get(pi).value+=weights[i];matches.get(pi).terms.push(t);}));
   if(semantic){matches.clear();const eligible=Array.from(semanticQuery.scores,(subject,pi)=>({subject,pi})).filter(e=>e.subject>=semanticModel.metadata.retrieval.minimumCosine&&(!options.currentOnly||(data.projects[e.pi].start<=options.referenceDate&&data.projects[e.pi].end>=options.referenceDate))).sort((a,b)=>b.subject-a.subject||a.pi-b.pi).slice(0,semanticModel.metadata.retrieval.maximumProjects);for(const {subject,pi} of eligible)matches.set(pi,{value:subject,terms:queryTerms.filter(t=>posting(t).includes(pi))});}
   const semanticProfile=semantic?semanticModel.similarities(profileTerms.join(' ')):null;
   const profiles=new Map();profileTerms.forEach(t=>posting(t).forEach(pi=>profiles.set(pi,(profiles.get(pi)||0)+1)));
   const roles=(options.roles||[]).filter(k=>ROLES[k]), weighting=getWeighting(options.weightPreset,roles.length>0),scored=[];
   matches.forEach((m,pi)=>{
    const p=data.projects[pi];
    if(options.currentOnly && (p.start>options.referenceDate || p.end<options.referenceDate))return;
    const subject=semantic?m.value:m.value/denominator;
    // Do not retrieve organisations on profile keywords alone or a single incidental term.
    if(!semantic&&(subject<0.12 || (queryTerms.length>=4 && m.terms.length<2)))return;
    scored.push({pi,subject,matched:m.terms,profile:semantic?Math.max(0,semanticProfile.scores[pi]):profileTerms.length?(profiles.get(pi)||0)/profileTerms.length:0,roles:roles.filter(k=>roleSets[k].has(pi))});
   });
   const candidates=new Map();
   scored.forEach(e=>data.projects[e.pi].orgs.forEach(oi=>{if(!candidates.has(oi))candidates.set(oi,[]);candidates.get(oi).push(e);}));
   const results=[];
   candidates.forEach((evidence,oi)=>{
    const org=data.organisations[oi];
    if(org.id==='999838850' || (options.country&&org.country!==options.country) || (options.type&&org.type!==options.type))return;
    if(options.connection==='new'&&org.bocconiProjects.length || options.connection==='existing'&&!org.bocconiProjects.length)return;
    const sorted=[...evidence].sort((a,b)=>b.subject-a.subject || b.profile-a.profile || a.pi-b.pi);
    // All score components use this same set of up to three cited records.
    const top=sorted.slice(0,3), covered=[...new Set(top.flatMap(e=>e.roles))];
    if(roles.length&&!covered.length)return;
    const subject=top[0].subject, gap=roles.length?covered.length/roles.length:0, profile=Math.max(...top.map(e=>e.profile));
    const components={idea:weighting.weights.idea*subject,gaps:weighting.weights.gaps*gap,profile:weighting.weights.profile*profile};
    const score=Math.min(100,Math.round(components.idea+components.gaps+components.profile));
    results.push({org,score,rawScore:components.idea+components.gaps+components.profile,features:{idea:subject,gaps:gap,profile},retrieval:{mode:semantic?'semantic':'keyword',model:semantic?semanticModel.metadata.id:null},components,weighting,covered,missing:roles.filter(k=>!covered.includes(k)),evidence:top.map(e=>({...e,project:data.projects[e.pi]})),matchingProjects:evidence.length});
   });
   const background={idea:0,gaps:0,profile:0};for(const r of results)for(const key of Object.keys(background))background[key]+=r.features[key]/results.length;
   for(const r of results)r.shapley={...explainShapley(r.features,weighting.weights,background),referenceCount:results.length};
   results.sort((a,b)=>b.score-a.score || b.components.idea-a.components.idea || a.org.name.localeCompare(b.org.name));
   return {results,recognised,unrecognised:queryTerms.filter(t=>!recognised.includes(t)),queryTerms,reason:results.length?'':'No candidates meet these filters and evidence requirements. Broaden the country, organisation type or missing expertise.'};
  }
  return {search,setSemanticModel};
 }
 const api={ROLES,WEIGHT_PRESETS,getWeighting,explainShapley,normalise,terms,createEngine};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ConsortiumMatcher=api;
})(typeof window!=='undefined'?window:this);
