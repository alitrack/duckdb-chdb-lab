import assert from 'node:assert/strict'
import {validate,assess,links} from './web/accept.mjs'
const q={id:'a',key:'id',tol:'0',fields:{}}
const table=values=>({meta:[{name:'id',type:'String'},{name:'v',type:'Decimal(30,2)'}],rows:values})
const spec={id:'a',expected:[{id:'a',v:'9007199254740993.01'}],rules:[{column:'v',min:'0',max:'9007199254740993.01',integer:true,detail:['items','v']}]}
const plan={cases:[q],tables:[{alias:'items'}]}
const check=x=>validate({cases:[x]},plan)
check(spec)
for(const x of [{...spec,id:'unknown'},{...spec,expected:[]},{...spec,rules:[{column:'v',mn:'1'}]},{...spec,expected:[{id:'a',v:1}]}])assert.throws(()=>check(x))
const data=table([['a','9007199254740993.02']])
const detail=table([['a','9007199254740993'],['b','0.01']])
const bad=assess(data,q,spec,()=>detail)
assert.equal(bad.differences.length,1)
assert.deepEqual(bad.violations.map(x=>x.rule),['max','integer','total'])
assert.equal(assess(table([['a',null]]),q,spec,()=>detail).violations[0].rule,'null')
assert.equal(assess(table([['a','9007199254740993.01']]),q,{...spec,rules:[{column:'v',detail:['items','v']}]},()=>detail).violations.length,0)
assert.throws(()=>assess(data,q,{...spec,expected:[...spec.expected,...spec.expected]},()=>detail))
const p=table([['1'],['2'],['2'],[null]]),c=table([['1'],['1'],['3'],['']])
assert.deepEqual(links(p,c,'id','id').map(x=>x.rule).sort(),['duplicate','empty-child','empty-parent','fanout','orphan'])
console.log('Independent expectations, rules, totals and joins passed')
