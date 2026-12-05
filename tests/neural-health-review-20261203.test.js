import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewedPreventionHealth, neuralReadiness } from '../src/lia-neural.js';
import { CATALOG } from '../src/lia-neural-learning-v11196.js';
import { LIA_NEURAL_RESEARCH_2026 } from '../src/lia-neural-research-2026.js';
import { VERIFIED_LIBRARY_IDS } from '../src/lia-neural-library-v11200.js';
import worker from '../src/worker.js';

const notes=[...CATALOG.map(n=>({...n,category:'conhecimento'})),
 ...LIA_NEURAL_RESEARCH_2026.filter(n=>VERIFIED_LIBRARY_IDS.includes(n.id))]
 .map(n=>({...n,status:'published',visibility:'public'}));
function fake(rows,fail=false){
 return {prepare(q){return {bind(...args){return {async first(){
  if(fail)throw Error('D1 temporarily unavailable');
  if(q.includes('sqlite_master'))return {name:'lia_kb_nodes'};
  if(q.includes('COUNT(*)'))return {total:rows.length};
  if(q.includes('AND source=? AND content=?')){
   const [id,source,content,category]=args;
   const found=rows.find(n=>n.id===id&&n.source===source&&n.content===content&&n.category===category&&n.status==='published'&&n.visibility==='public');
   return found?{id}:null;
  }
  return null;
 }}}}}};
}
test('Conta exclusivamente notas editoriais intactas, públicas e publicadas',async()=>{
 const DB=fake([...notes,{...notes[0],id:'other-unreviewed'}]);
 const result=await reviewedPreventionHealth(DB);
 assert.equal(result.reviewed_published_count,notes.length);
 assert.equal(result.verified,true);
 assert.equal(result.catalog_size,notes.length);
});
test('Rascunho, nota privada, arquivada ou alterada não infla prevenção',async()=>{
 const rows=notes.map((n,i)=>i===0?{...n,status:'draft'}:i===1?{...n,visibility:'private'}:i===2?{...n,status:'archived'}:i===3?{...n,content:'alterado'}:n);
 const result=await reviewedPreventionHealth(fake(rows));
 assert.equal(result.reviewed_published_count,notes.length-4);
});
test('Falha D1 não equivale a uma biblioteca vazia',async()=>{
 const DB=fake([],true);
 const result=await neuralReadiness({DB});
 assert.equal(result.counts_valid,false);
 assert.equal(result.published_count,null);
 assert.equal(result.reason,'DB_UNAVAILABLE');
 assert.equal((await reviewedPreventionHealth(DB)).reviewed_published_count,null);
 const response=await worker.fetch(new Request('https://educa.example/api/lia/neural/health'),{DB});
 assert.equal(response.status,503);
 assert.equal((await response.json()).ok,false);
});
test('Biblioteca realmente vazia tem contagem zero válida',async()=>{
 const result=await neuralReadiness({DB:fake([])});
 assert.equal(result.counts_valid,true);
 assert.equal(result.published_count,0);
 assert.equal(result.prevention.reviewed_published_count,0);
 assert.equal(result.reason,'REVIEW_REQUIRED');
});
