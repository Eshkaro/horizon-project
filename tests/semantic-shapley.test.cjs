const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {createModel}=require('../matcher-semantic.js');
const {createEngine,explainShapley}=require('../matcher-engine.js');
const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../data/'+name),'utf8'));
const corpus=read('matcher-corpus.json'),modelJSON=read('semantic-model.json');
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../data/matcher-corpus.json'))).digest('hex'),modelJSON.metadata.corpusSHA256);
const model=createModel(modelJSON,corpus.projects.map(p=>p.id));
for(const fixture of read('semantic-test-fixtures.json')){
 const result=model.similarities(fixture.query);
 assert.ok(Math.abs((result.norm?1:0)-fixture.norm)<1e-6);
 const top=Array.from(result.scores,(score,i)=>({id:corpus.projects[i].id,score,i})).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,5);
 assert.deepEqual(top.map(x=>x.id),fixture.top.map(x=>x.id));
 top.forEach((r,i)=>assert.ok(Math.abs(r.score-fixture.top[i].cosine)<1e-5));
}
assert.throws(()=>createModel(modelJSON,['wrong corpus']));
const weights={idea:43,gaps:43,profile:14},features={idea:0.8,gaps:0.4,profile:0.5},reference={idea:0.3,gaps:0.6,profile:0.5};
const explanation=explainShapley(features,weights,reference);
for(const key of Object.keys(weights))assert.ok(Math.abs(explanation.contributions[key]-weights[key]*(features[key]-reference[key]))<1e-10);
assert.ok(explanation.contributions.gaps<0);
assert.equal(explanation.contributions.profile,0);
assert.ok(Math.abs(explanation.baseValue+Object.values(explanation.contributions).reduce((a,b)=>a+b,0)-explanation.prediction)<1e-10);
const symmetric=explainShapley({idea:0.8,gaps:0.8,profile:0.4},weights,{idea:0.2,gaps:0.2,profile:0.4});
assert.ok(Math.abs(symmetric.contributions.idea-symmetric.contributions.gaps)<1e-10);
// Compare the enumerated result with explicit marginal contributions over all 6 orders.
const orders=[['idea','gaps','profile'],['idea','profile','gaps'],['gaps','idea','profile'],['gaps','profile','idea'],['profile','idea','gaps'],['profile','gaps','idea']];
const phi={idea:0,gaps:0,profile:0},score=x=>Object.keys(weights).reduce((s,k)=>s+weights[k]*x[k],0);
for(const order of orders){const x={...reference};for(const k of order){const before=score(x);x[k]=features[k];phi[k]+=(score(x)-before)/6;}}
for(const k of Object.keys(phi))assert.ok(Math.abs(phi[k]-explanation.contributions[k])<1e-10);
const engine=createEngine(corpus),base={researcher:'bosetti',idea:'urban green spaces climate resilience',roles:['urban','environment'],weightPreset:'balanced',referenceDate:'2026-12-02',retrievalMode:'semantic'};
assert.throws(()=>engine.search(base));engine.setSemanticModel(model);
const found=engine.search(base).results;assert.ok(found.length>=5);
const mean={idea:0,gaps:0,profile:0};for(const r of found)for(const k of Object.keys(mean))mean[k]+=r.features[k]/found.length;
for(const r of found){
 assert.ok(Math.abs(r.shapley.baseValue+Object.values(r.shapley.contributions).reduce((s,x)=>s+x,0)-r.rawScore)<1e-9);
 assert.equal(r.shapley.referenceCount,found.length);
 for(const k of Object.keys(mean))assert.ok(Math.abs(mean[k]-r.shapley.referenceFeatures[k])<1e-10);
 assert.ok(r.evidence.every(e=>e.project.orgs.includes(corpus.organisations.indexOf(r.org))));
 assert.equal(r.retrieval.model,model.metadata.id);
}
const italy=engine.search({...base,country:'IT',type:'HES'}).results;
assert.ok(italy.length&&italy.every(r=>r.org.country==='IT'&&r.org.type==='HES'));
const active=engine.search({...base,currentOnly:true}).results;
assert.ok(active.length&&active.every(r=>r.evidence.every(e=>e.project.start<=base.referenceDate&&e.project.end>=base.referenceDate)));
assert.equal(engine.search({...base,idea:'zzzxxyyqq'}).results.length,0);
assert.equal(engine.search({...base,idea:'the and for'}).results.length,0);
assert.deepEqual(engine.search(base).results.slice(0,5).map(r=>r.org.id),found.slice(0,5).map(r=>r.org.id));
console.log('JS LSA agrees with scikit-learn fixtures; corpus identity, evidence membership, filters, empty states and determinism pass.');
console.log('Exact Shapley efficiency, dummy, symmetry, negative contributions and all six permutations pass.');
console.log('Semantic top five:',found.slice(0,5).map(r=>r.org.name+' ('+r.score+')').join('; '));
