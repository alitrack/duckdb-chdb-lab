import assert from 'node:assert/strict'
import {compare} from './web/compare.mjs'
const sample=(...rows)=>({rows,meta:[{name:'id',type:'Int64'},{name:'value',type:'Decimal(20, 2)'}]})
const a=sample(['1','9007199254740993.01'],['2',null])
const b=sample(['2',null],['1','9007199254740993.02'])
const check=(b,t='0')=>compare(a,b,'id',t)
assert.equal(check(b).changes.length,1)
assert.equal(check(b,'1e-2').tolerated,1)
assert.equal(check(sample(['2','0'],['3','5']),'9').changes.length,3)
for(const x of ['-1','','Infinity','1e9000'])assert.throws(()=>check(b,x))
for(const x of [null,'2',''])assert.throws(()=>check(sample(['2','5'],[x,'4'])))
assert.throws(()=>compare(a,b,'missing','0'))
assert.throws(()=>check({...b,meta:b.meta.slice(1)}))
console.log('Key and tolerance checks passed')
