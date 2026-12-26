import {compare,decimal,scaled,kind} from './compare.mjs'
const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)
const shape=(o,keys)=>object(o)&&Object.keys(o).every(k=>keys.includes(k))
const name=s=>typeof s==='string'&&s.trim()!==''
function check(ok,where){if(!ok)throw Error('Invalid acceptance check / 验收配置无效 · '+where)}
function order(a,b){const [x,y]=scaled(decimal(a),decimal(b));return x-y}
export function validate(data,plan){
  const ref=v=>Array.isArray(v)&&v.length===2&&v.every(name)&&plan.tables.some(m=>m.alias===v[0])
  check(shape(data,['cases','joins'])&&Array.isArray(data.cases)&&data.cases.length===plan.cases.length,'cases')
  const seen=new Set()
  for(const c of data.cases){
    check(shape(c,['id','expected','rules'])&&plan.cases.some(q=>q.id===c.id)&&!seen.has(c.id),'id')
    seen.add(c.id)
    check(Array.isArray(c.expected)&&c.expected.length>0&&c.expected.length<=10000&&c.expected.every(row=>object(row)&&Object.values(row).every(v=>v===null||typeof v==='string')),c.id+' expected')
    check(c.rules===undefined||Array.isArray(c.rules)&&c.rules.length<=64,c.id+' rules')
    for(const r of c.rules??[]){
      check(shape(r,['column','min','max','integer','detail'])&&name(r.column)&&Object.keys(r).length>1,c.id+' rule')
      for(const k of ['min','max'])if(k in r){check(name(r[k]),k);decimal(r[k])}
      if('min' in r&&'max' in r)check(order(r.min,r.max)<=0,r.column)
      if('integer' in r)check(r.integer===true,'integer')
      if('detail' in r)check(ref(r.detail),'detail')
    }
  }
  check(data.joins===undefined||Array.isArray(data.joins)&&data.joins.length<=16,'joins')
  for(const j of data.joins??[])check(shape(j,['parent','child'])&&ref(j.parent)&&ref(j.child),'join')
  return data
}
function index(table,n,numeric=false){
  const i=table.meta.findIndex(m=>m.name===n)
  check(i>=0&&(!numeric||kind(table.meta[i].type)==='number'),n)
  return i
}
// Sum with an exact shared exponent, including for integer values above 2^53.
function sum(table,n){
  const i=index(table,n,true)
  let total=0n,exponent=0
  for(const row of table.rows){
    if(row[i]===null)return null
    const [v,e]=decimal(row[i]),base=Math.min(exponent,e)
    total=total*10n**BigInt(exponent-base)+v*10n**BigInt(e-base);exponent=base
  }
  if(!table.rows.length)return null
  const digits=(total<0n?-total:total).toString().padStart(1-exponent,'0')
  return (total<0n?'-':'')+(exponent?digits.slice(0,exponent)+'.'+digits.slice(exponent):digits)
}
export function assess(actual,q,spec,source){
  const keys=q.key.split(',').map(s=>s.trim()),names=actual.meta.map(m=>m.name)
  const rows=spec.expected.map(row=>{
    check(Object.keys(row).length===names.length&&names.every(k=>Object.hasOwn(row,k)),q.id+' columns')
    return names.map(k=>row[k])
  })
  const diff=compare(actual,{meta:actual.meta,rows},keys,q.tol,q.fields)
  const differences=diff.changes.map(d=>d.only?{...d,only:d.only==='DuckDB'?'actual':'expected'}:{id:d.id,column:d.column,actual:d.duck,expected:d.ch})
  const violations=[],totals=[]
  for(const r of spec.rules??[]){
    const column=r.column,i=index(actual,column,true)
    for(const row of actual.rows){
      const v=row[i],id=keys.map(k=>row[names.indexOf(k)])
      const fail=rule=>violations.push({rule,id,column,value:v})
      if(v===null){fail('null');continue}
      if('min' in r&&order(v,r.min)<0)fail('min')
      if('max' in r&&order(v,r.max)>0)fail('max')
      if(r.integer){const [a,b]=scaled(decimal(v),[1n,0]);if(a%b!==0n)fail('integer')}
    }
    if(r.detail){
      const [alias,n]=r.detail,summary=sum(actual,column),detail=sum(source(alias),n)
      totals.push({column,summary,detail})
      if(summary===null||detail===null||order(summary,detail)!==0n)violations.push({rule:'total',column,summary,detail})
    }
  }
  return {differences,violations,totals,tolerated:diff.tolerated}
}
export function links(parent,child,pk,fk){
  const issues=[]
  function count(table,key,side){
    const i=index(table,key),counts=new Map()
    table.rows.forEach((r,j)=>{
      const v=r[i]
      if(v===null||!v.trim())issues.push({rule:'empty-'+side,row:j+1})
      else counts.set(v,(counts.get(v)??0)+1)
    })
    return counts
  }
  const parents=count(parent,pk,'parent'),children=count(child,fk,'child')
  for(const [id,n] of parents){
    if(n>1)issues.push({rule:'duplicate',id,count:n})
    const m=children.get(id)??0
    if(m>1)issues.push({rule:'fanout',id,parents:n,children:m,extraRows:n*(m-1)})
  }
  for(const [id,n] of children)if(!parents.has(id))issues.push({rule:'orphan',id,count:n})
  return issues
}
export async function inspect(spec,execute){
  const refs=new Map(),tables=new Map(),joins=[]
  function add([alias,n]){
    check(/^[A-Za-z_][A-Za-z_0-9]{0,62}$/.test(n),n)
    if(!refs.has(alias))refs.set(alias,new Set())
    refs.get(alias).add(n)
  }
  for(const j of spec.joins??[]){add(j.parent);add(j.child)}
  for(const c of spec.cases)for(const r of c.rules??[])if(r.detail)add(r.detail)
  for(const [alias,columns] of refs){
    const sql=`SELECT ${[...columns].map(n=>`"${n}"`).join(',')} FROM "${alias}"`
    tables.set(alias,await execute([sql,sql]))
  }
  for(const {parent,child} of spec.joins??[]){
    const sides=[0,1].map(i=>links(tables.get(parent[0])[i],tables.get(child[0])[i],parent[1],child[1]))
    joins.push({parent,child,sides})
  }
  function preview(pair,q,audit){
    const keys=q.key.split(',').map(k=>k.trim())
    const lookup=pair.map(table=>{
      const positions=keys.map(k=>index(table,k))
      return new Map(table.rows.map(row=>[JSON.stringify(positions.map(i=>row[i])),row]))
    })
    const cells=new Map()
    for(const a of audit)for(const d of a.differences){
      if(d.only)continue
      const token=JSON.stringify(keys.length===1?[d.id]:d.id)
      const values=pair.map((table,i)=>lookup[i].get(token)?.[index(table,d.column)])
      cells.set(JSON.stringify([d.id,d.column]),[d.id,d.column,...values,d.expected])
      if(cells.size===100)return [...cells.values()]
    }
    return [...cells.values()]
  }
  return {joins,preview,audit:(pair,q)=>pair.map((actual,i)=>assess(actual,q,spec.cases.find(c=>c.id===q.id),alias=>tables.get(alias)[i]))}
}
