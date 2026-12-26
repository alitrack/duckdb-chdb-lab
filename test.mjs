import assert from 'node:assert/strict'
import {suite, classify, trend, validate, csv} from './web/report.mjs'
const row=x=>({width:1,rows:[[x]]})
const q={id:'fee',duck:'SELECT 1',ch:'SELECT 1',fix:'SELECT 1'}
const entry={id:'fee',phase:'original',sql:[q.duck,q.ch],results:[row(1),row(1)]}
const diff={...entry,results:[row(1),row('1')]}
const fail={...entry,results:[row(1),{error:'bad sql'}]}
assert.equal(classify(entry),'match')
assert.equal(classify(diff),'diff')
assert.equal(classify(fail),'error')
assert.equal(classify({...entry,results:[{error:'Catalog Error: Scalar Function with name missing does not exist!'},row(1)]}),'missing')
assert.equal(trend(diff,entry),'regression')
assert.equal(trend(entry,diff),'resolved')
assert.equal(trend(fail,diff),'regression')
assert.equal(trend({...entry,results:[row(2),row(2)]},entry),'changed')
assert.equal(trend({...diff,sql:['SELECT 2',q.ch]},entry),'sql')
assert.equal(trend(entry,entry),'stable')
assert.equal(trend(entry,null),'added')
assert.throws(()=>suite([q,q]))
assert.throws(()=>suite([{...q,duck:'DROP TABLE t'}]))
assert.throws(()=>suite(Array(101).fill(q)))
assert.throws(()=>suite([]))
const base={time:new Date().toISOString(),format:'dc-lab/1',versions:['v1','v2'],records:[entry]}
validate(base)
for(const records of [[entry,entry],[],[{...entry,phase:'rewrite'}],[{...entry,results:[row(1)]}],[{...entry,results:[row(1),{width:1,rows:[[]]}]}]])assert.throws(()=>validate({...base,records}))
assert.ok(csv({...base,records:[{...entry,results:[row('=2+2'),row(null)]}]}).includes('=2+2'))
console.log('Report checks passed')
