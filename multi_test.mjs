import assert from 'node:assert/strict'
import {compare} from './web/compare.mjs'
const meta=['dept','month','cost','days'].map((name,i)=>({name,type:i<2?'String':'Float64'}))
const a={meta,rows:[['a,b','c','1','2'],['a','b,c','2','3']]}
const b={meta,rows:[['a','b,c','2.01','4'],['a,b','c','1','2']]}
const keys=['dept','month']
const result=compare(a,b,keys,'1',{cost:'0.01',days:'0'})
assert.equal(result.matched,1)
assert.equal(result.tolerated,1)
assert.deepEqual(result.changes,[{id:['a','b,c'],column:'days',duck:'3',ch:'4'}])
for(const fields of [{bad:'1'},{dept:'2'},{cost:'-1'}])assert.throws(()=>compare(a,b,keys,'0',fields))
for(const k of [[],['dept','dept'],['month','bad']])assert.throws(()=>compare(a,b,k,'0'))
for(const rows of [[a.rows[0],a.rows[0]],[['a',null,'1','2']]])assert.throws(()=>compare(a,{meta,rows},keys,'0'))
console.log('Composite keys and per-column tolerances passed')
