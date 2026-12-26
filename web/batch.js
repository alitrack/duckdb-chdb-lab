import {start,query} from './engine.js'
import {suite,validate,trend,classify,key,csv} from './report.mjs'
const $=id=>document.getElementById(id)
const zh=new URLSearchParams(location.search).get('lang')==='zh',t=(a,b)=>zh?b:a
const labels={match:t('Match','一致'),diff:t('Different','差异'),missing:t('Missing function','缺少函数'),error:t('Error','执行错误'),
  stable:t('Unchanged','未变化'),changed:t('Changed','内容变化'),regression:t('Regression','新增回归'),resolved:t('Now equal','已对齐'),
  added:t('Added','新增'),removed:t('Removed','已移除'),sql:t('SQL changed','SQL 已变更')}
const title=t('Batch checks','批量迁移体检')
document.documentElement.lang=zh?'zh-CN':'en';document.title=title+' · SQL Lab'
document.querySelector('h1').textContent=title
$('home').href='./?lang='+t('en','zh');$('lang').textContent=t('中文','English')
$('lang').onclick=()=>{location.search='?lang='+t('zh','en')}
$('intro').textContent=t('Run all original queries and available rewrites. Import trusted SELECTs only. SQL can access external data. Exports contain SQL and results. Reloading clears this page.',
  '运行全部原始查询和可用改写。仅导入可信的 SELECT，SQL 可能访问外部数据。导出包含 SQL 和结果，刷新或切换语言会清空本页。')
$('source').textContent=t('Optional case library · JSON ≤ 1 MiB','可选用例库 · JSON ≤ 1 MiB')
$('baseline').textContent=t('Compare with a prior JSON report · ≤ 16 MiB','对比历史 JSON 报告 · ≤ 16 MiB')
$('forget').textContent=t('Remove baseline','移除历史报告');$('reset').textContent=t('Use built-ins','恢复内置用例')
const progress=document.querySelector('progress'),limit=16*1024*1024
let presetData,presets,active,prior,report
function lock(busy){
  for(const el of document.querySelectorAll('button,input'))el.disabled=busy
  $('run').disabled=busy||!active
  $('json').disabled=$('csv').disabled=busy||!report
  $('forget').disabled=busy||!prior
  $('reset').disabled=busy||!presets
}
function selectCases(data,name){
  active=data;report=null;progress.value=0
  const fixes=data.filter(q=>q.fix).length
  $('size').textContent=`${name} · ${data.length} ${t('cases','例')} + ${fixes} ${t('rewrites','个改写')}`
  $('run').textContent=t(`▶ Run ${data.length} cases`,`▶ 运行 ${data.length} 个用例`)
  $('status').textContent=t('Ready · nothing has run','就绪 · 尚未运行')
  $('versions').textContent=$('counts').textContent=$('warning').textContent='';$('list').replaceChildren()
}
const versions=r=>`DuckDB ${r.versions[0]}  ·  chDB ${r.versions[1]}`
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
function render(){
  $('previous').textContent=prior?[prior.time,versions(prior)].join(' · '):t('No baseline','无历史报告')
  if(!report)return
  const list=$('list');list.replaceChildren()
  const titles=active===presets?new Map(presetData.map(x=>[x.id,x.text[+zh]])):new Map()
  const before=new Map(prior?.records.map(r=>[key(r),r]))
  const counts=new Map()
  function add(now,old){
    const r=now||old,delta=prior?trend(now,old):null
    const item=document.createElement('details'),head=document.createElement('summary')
    head.append(element('b',titles.get(r.id)||r.id),element('span',r.phase==='original'?t('Original','原始'):t('Rewrite','改写')))
    if(now){
      const code=classify(now),badge=element('em',labels[code]);badge.className=code;head.append(badge)
    }
    if(delta){head.append(element('small',labels[delta]));counts.set(delta,(counts.get(delta)||0)+1)}
    item.append(head,element('small',r.id))
    for(const [record,label] of [[now,t('Current','本次')],[old,t('Previous','历史')]]){
      if(!record)continue
      item.append(element('strong',label+' · '+labels[classify(record)]))
      record.sql.forEach((sql,k)=>item.append(element('pre',`${['DuckDB','chDB'][k]}\n${sql}\n${JSON.stringify(record.results[k])}`)))
    }
    list.append(item)
  }
  for(const r of report.records){add(r,before.get(key(r)));before.delete(key(r))}
  for(const r of before.values())add(null,r)
  const totals=(keys)=>keys.filter(k=>counts.has(k)).map(k=>`${labels[k]} ${counts.get(k)}`).join('　')
  const stats=$('counts')
  stats.replaceChildren()
  for(const phase of ['original','rewrite']){
    const rows=report.records.filter(r=>r.phase===phase)
    if(!rows.length)continue
    const line=phase==='original'?t('Original','原始'):t('Rewrite','改写')
    const text=['match','diff','missing','error'].map(k=>{
      const n=rows.filter(r=>classify(r)===k).length
      return n?`${labels[k]} ${n}`:''
    }).filter(Boolean).join('　')
    stats.append(element('div',line+' · '+text))
  }
  if(prior)stats.append(element('div',t('History · ','对照历史 · ')+totals(['regression','resolved','changed','sql','added','removed','stable'])))
}
async function load(input,isCases){
  const file=input.files[0];if(!file)return
  lock(true);$('warning').textContent=''
  try{
    if(file.size>(isCases?1024*1024:limit))throw Error(t('File too large','文件过大'))
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
    if(isCases)selectCases(suite(data),file.name)
    else{prior=validate(data);render()}
  }catch(e){$('warning').textContent=t('Rejected. Previous selection retained. ','导入失败，保留原选择。')+e.message}
  finally{input.value='';lock(false)}
}
$('cases').onchange=()=>load($('cases'),true);$('prior').onchange=()=>load($('prior'),false)
$('forget').onclick=()=>{prior=null;$('warning').textContent='';render();lock(false)}
const defaults=()=>selectCases(presets,t('Built-in','内置'))
$('reset').onclick=()=>{defaults();lock(false)}
async function run(){
  lock(true);report=null;progress.value=0
  $('status').textContent=t('Loading WASM…','正在加载 WASM…')
  $('versions').textContent=$('counts').textContent=$('warning').textContent='';$('list').replaceChildren()
  let engine
  try{
    engine=await start()
    const next={format:'dc-lab/1',time:new Date().toISOString(),versions:engine.versions,records:[]}
    $('versions').textContent=[next.time,versions(next)].join(' · ')
    progress.max=active.length+active.filter(q=>q.fix).length
    let bytes=0
    for(const q of active){
      for(const phase of q.fix?['original','rewrite']:['original']){
        const sql=[q.duck,phase==='rewrite'?q.fix:q.ch]
        $('status').textContent=`${progress.value} / ${progress.max} · ${q.id}`
        const results=await Promise.all(engine.clients.map(async (client,k)=>{
          try{return await query(k,client,sql[k],t)}catch(e){return {error:String(e)}}
        }))
        const record={id:q.id,phase,sql,results}
        next.records.push(record);progress.value++
        bytes+=new Blob([JSON.stringify(record)]).size
        if(bytes>limit)break
      }
      if(bytes>limit)break
    }
    if(new Blob([JSON.stringify(next)]).size>limit)throw Error(t('Report exceeds 16 MiB. Split the suite.','报告超出 16 MiB，请拆分用例库。'))
    report=validate(next);render()
    const fixes=next.records.filter(r=>r.phase==='rewrite')
    const aligned=fixes.filter(r=>classify(r)==='match').length
    if(!fixes.length){$('status').textContent=t(`Completed ${progress.value} comparisons`,`已完成 ${progress.value} 项对比`);return}
    $('status').textContent=t(`Completed ${progress.value} comparisons · ${aligned}/${fixes.length} rewrites match`,`已完成 ${progress.value} 项对比 · 改写一致 ${aligned}/${fixes.length}`)
  }catch(e){report=null;$('status').textContent=t('Batch failed','批量运行失败');$('warning').textContent=String(e)}
  finally{try{await engine?.close()}finally{lock(false)}}
}
$('run').onclick=run
function download(type){
  const blob=type==='csv'?new Blob(['\ufeff',csv(report)],{type:'text/csv;charset=utf-8'}):new Blob([JSON.stringify(report)],{type:'application/json'})
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`sql-lab-${report.time.replaceAll(':','-')}.${type}`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
for(const type of ['json','csv'])$(type).onclick=()=>download(type)
lock(true)
try{presetData=await (await fetch('./cases.json')).json();presets=suite(presetData);defaults();render()}
catch(e){$('warning').textContent=String(e)}finally{lock(false)}
