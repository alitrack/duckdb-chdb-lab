const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const pair=a=>Array.isArray(a)&&a.length===2
const idOK=id=>typeof id==='string'&&/^[a-zA-Z0-9][\w.-]{0,79}$/.test(id)
const queryOK=s=>typeof s==='string'&&s.length<=16000&&/^\s*select\b/i.test(s)&&!s.trim().replace(/;$/,'').includes(';')
export function suite(data){
  assert(Array.isArray(data)&&data.length>0&&data.length<=100,'1–100 cases / 用例')
  const seen=new Set()
  return data.map((q,i)=>{
    assert(idOK(q?.id)&&!seen.has(q.id)&&queryOK(q.duck)&&queryOK(q.ch)&&
      (q.fix===undefined||queryOK(q.fix)),`Invalid case / 用例无效 #${i+1}`)
    seen.add(q.id)
    return {id:q.id,duck:q.duck,ch:q.ch,fix:q.fix}
  })
}
const scalar=v=>v===null||typeof v==='boolean'||typeof v==='string'||(Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER)
function resultOK(v){
  if(!v||typeof v!=='object')return false
  if('error' in v)return typeof v.error==='string'&&!!v.error&&Object.keys(v).length===1
  return Object.keys(v).length===2&&Number.isInteger(v.width)&&v.width>0&&v.width<=20&&
    Array.isArray(v.rows)&&v.rows.length<=100&&v.rows.every(r=>Array.isArray(r)&&r.length===v.width&&r.every(scalar))
}
export const key=r=>r.id+'/'+r.phase
export function validate(report){
  const error='Invalid report / 报告无效'
  assert(typeof report?.time==='string'&&Number.isFinite(Date.parse(report.time)),error)
  assert(report?.format==='dc-lab/1'&&pair(report.versions)&&report.versions.every(v=>typeof v==='string'&&v.trim()),error)
  assert(Array.isArray(report.records)&&report.records.length>0&&report.records.length<=200,error)
  const seen=new Map()
  for(const r of report.records){
    assert(idOK(r?.id)&&['original','rewrite'].includes(r.phase)&&!seen.has(key(r))&&
      pair(r.sql)&&r.sql.every(queryOK)&&pair(r.results)&&r.results.every(resultOK),error)
    seen.set(key(r),r)
  }
  assert(report.records.filter(r=>r.phase==='original').length<=100,error)
  for(const r of report.records)if(r.phase==='rewrite')assert(seen.get(r.id+'/original')?.sql[0]===r.sql[0],error)
  return report
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const missing=/UNKNOWN_FUNCTION|Function with name [^\n]*does not exist|no function matches the given name(?! and argument types)/i
export function classify(r){
  const [a,b]=r.results
  if(a.error||b.error)return r.results.some(x=>x.error&&missing.test(x.error))?'missing':'error'
  return a.width===b.width&&same(a.rows,b.rows)?'match':'diff'
}
export function trend(now,old){
  if(!old)return 'added'
  if(!now)return 'removed'
  if(!same(now.sql,old.sql))return 'sql'
  const a=classify(old),b=classify(now)
  if(a!==b){
    if(b==='match')return 'resolved'
    if(a==='match'||a==='diff')return 'regression'
  }
  const values=r=>r.results.map(x=>x.error??[x.width,x.rows])
  return same(values(now),values(old))?'stable':'changed'
}
export function csv(report){
  const cell=x=>'"'+String(x).replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
  return ['id,phase,status,duck_version,ch_version,duck_sql,ch_sql,duck_result,ch_result',
    ...report.records.map(r=>[r.id,r.phase,classify(r),...report.versions,...r.sql,...r.results.map(x=>JSON.stringify(x))].map(cell).join(','))].join('\r\n')+'\r\n'
}
