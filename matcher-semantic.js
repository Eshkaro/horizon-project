(function(root){
 'use strict';
 function decode(text,expected){
  const raw=atob(text),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  if(bytes.length!==expected*4)throw new Error('Model array has the wrong length.');
  const view=new DataView(bytes.buffer),out=new Float32Array(expected);
  for(let i=0;i<expected;i++){out[i]=view.getFloat32(i*4,true);if(!Number.isFinite(out[i]))throw new Error('Model contains non-finite values.');}
  return out;
 }
 function createModel(model,projectIDs){
  const meta=model.metadata,dimensions=meta.dimensions,vocabulary=model.vocabulary;
  if(!Number.isInteger(dimensions)||dimensions<1||dimensions>512||vocabulary.length>50000)throw new Error('Unsupported model dimensions.');
  if(model.projectIDs.length!==projectIDs.length||model.projectIDs.some((id,i)=>id!==projectIDs[i]))throw new Error('Model and project corpus do not match.');
  const lookup=new Map(vocabulary.map((word,i)=>[word,i]));
  const idf=decode(model.idf,vocabulary.length),projection=decode(model.projection,vocabulary.length*dimensions),documents=decode(model.projectVectors,projectIDs.length*dimensions);
  function vectorise(text){
   const tokens=String(text||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/\b[a-z]{3,}\b/g)||[],counts=new Map();
   for(const token of tokens)if(lookup.has(token))counts.set(token,(counts.get(token)||0)+1);
   const vector=new Float64Array(dimensions);
   for(const [word,count] of counts){const i=lookup.get(word),weight=(1+Math.log(count))*idf[i];for(let j=0;j<dimensions;j++)vector[j]+=weight*projection[i*dimensions+j];}
   const norm=Math.hypot(...vector);if(norm)for(let j=0;j<dimensions;j++)vector[j]/=norm;
   return {vector,recognised:[...counts.keys()],norm};
  }
  function similarities(text){
   const query=vectorise(text),scores=new Float64Array(projectIDs.length);
   if(query.norm)for(let i=0;i<scores.length;i++){let score=0;for(let j=0;j<dimensions;j++)score+=query.vector[j]*documents[i*dimensions+j];scores[i]=Math.max(-1,Math.min(1,score));}
   return {...query,scores};
  }
  return {metadata:meta,vectorise,similarities};
 }
 const api={createModel};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HorizonSemantic=api;
})(typeof window!=='undefined'?window:this);
