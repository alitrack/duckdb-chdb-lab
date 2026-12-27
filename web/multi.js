import {validate as checkTruth,inspect} from './accept.mjs'
import {start} from './engine.js'
import {register} from './files.js'
import {compare} from './compare.mjs'
import {suite} from './report.mjs'
const $=id=>document.getElementById(id),url=new URL(location.href),MiB=1024**2
let pref,report
try{pref=localStorage.getItem('dc-lang')}catch{}
const zh=(url.searchParams.get('lang')||pref)==='zh',t=(a,b)=>zh?b:a
document.documentElement.lang=t('en','zh-CN')
const labels={auditDemo:t('Try a shared error','试用两端同错示例'),acceptTitle:t('Independent expected results (optional)','独立预期值与业务规则（可选）'),
  acceptHint:t('One JSON file for all cases. Use strings or null for expected cells. The plan excludes these values. Loading a plan clears them.','所有用例共用一个 JSON 文件。预期单元格使用字符串或 null。保存方案不含预期值，打开方案后请重新导入。'),
  exportTruth:t('Save expectations','保存预期文件'),resetTruth:t('Clear expectations','清空预期'),title:t('Multi-table checks','多表迁移体检'),lang:t('中文','English'),local:t('Single file','单表对比'),
  intro:t('Map each file to a table, then compare queries by key. The demo shows how a one-to-many JOIN duplicates a bill and how a missing payment changes an average.',
  '每份文件对应一张表，按结果主键批量对比。示例演示一次住院有多笔缴费时费用如何被重复累计，以及缺少缴费记录时均值如何变化。'),
  demo:t('Load synthetic JOIN demo','载入模拟 JOIN 示例'),config:t('Save plan','保存方案'),loadTitle:t('Open plan or batch JSON','打开方案或批量用例 JSON'),
  t1:t('01   Table mapping','01   文件与表名'),t2:t('02   Query pairs','02   对比用例'),t3:t('03   Results','03   对比结果'),
  addTable:t('+ Table','＋ 添加表'),addCase:t('+ Case','＋ 添加用例'),run:t('Run all','运行全部'),save:t('Download report','下载报告'),
  tip:t('Use identical output aliases. Separate key columns with commas. Column tolerances override the default, e.g. {"cost":"0.01","days":"0"}.',
  '两侧结果列名须一致。用英文逗号分隔主键列。字段容差优先于默认值，如 {"cost":"0.01","days":"0"}。'),
  limits:t('Up to 8 CSV or Parquet files, 16 MiB total. 100 cases, 10,000 rows × 64 columns per side. Plan 1 MiB, report 16 MiB. Use trusted SQL and de-identified data. Reloading resets the page.',
  '最多 8 个 CSV 或 Parquet 文件，合计 16 MiB。最多 100 例，每端结果最多 10000 行 × 64 列。方案 1 MiB，报告 16 MiB。仅用可信 SQL 和脱敏数据。刷新或切换语言会清空本页。')}
for(const [id,v] of Object.entries(labels))$(id).textContent=v
document.title='SQL Lab · '+labels.title
$('local').href='local.html?lang='+t('en','zh')
$('lang').onclick=()=>{const l=t('zh','en');try{localStorage.setItem('dc-lang',l)}catch{}url.searchParams.set('lang',l);location.href=url}
const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el}
const requireOK=(ok,msg)=>{if(!ok)throw Error(msg)}
function clear(){report=null;$('save').disabled=true;$('results').replaceChildren();say('')}
function say(s,state='idle'){$('status').textContent=s;$('status').dataset.state=state}
function action(fn){return async()=>{
  $('form').disabled=true;clear()
  try{await fn()}catch(e){clear();say(e.message,'error')}
  finally{$('form').disabled=false}
}}
function field(parent,name,label,value,tag='input'){
  const wrap=node('label',label),input=node(tag);input.className=name;input.value=value;input.spellcheck=false
  wrap.append(input);parent.append(wrap);return input
}
function remove(box,parent){
  const button=node('button',t('Remove','移除'));button.onclick=()=>{box.remove();clear()};parent.append(button)
}
function addTable(alias='',filename='',demo){
  clear();if($('tables').childElementCount>=8)return say(t('Maximum 8 tables','最多 8 张表'),'error')
  const box=node('section');field(box,'alias',t('Table','表名'),alias)
  const input=field(box,'data',t('File','文件'),'');input.type='file';input.accept='.csv,.parquet'
  const hint=node('small',demo?t('Using demo · ','使用示例 · ')+demo.name:filename?t('Previous file · ','上次文件 · ')+filename:'')
  box.file=demo;box.previous=filename
  input.onchange=()=>{box.file=input.files[0];hint.textContent='';clear()}
  box.append(hint);remove(box,box);$('tables').append(box)
}
function addCase(q={}){
  clear();if($('cases').childElementCount>=100)return say(t('Maximum 100 cases','最多 100 个用例'),'error')
  const box=node('section'),bar=node('div'),grid=node('div');bar.className='bar';grid.className='grid'
  field(bar,'id','ID',q.id??'');field(bar,'key',t('Keys','主键'),q.key??'id')
  field(bar,'tol',t('Absolute tolerance','默认绝对容差'),q.tol??'0').size=9
  field(bar,'fields',t('Column tolerances','字段容差'),JSON.stringify(q.fields??{})).size=28
  remove(box,bar);box.append(bar,grid)
  for(const [k,title] of [['duck','DuckDB'],['ch','chDB']])field(grid,k,title,q[k]??'SELECT * FROM src','textarea')
  const details=node('details');details.append(node('summary',t('Optional chDB rewrite','可选 chDB 改写')))
  field(details,'fix','chDB',q.fix??'','textarea');details.open=!!q.fix;box.append(details);$('cases').append(box)
}
const value=(el,k)=>el.querySelector('.'+k).value.trim()
function validate(list){
  return suite(list).map((q,i)=>{
    const {key='id',tol='0',fields={}}=list[i]
    requireOK(typeof key==='string'&&key.split(',').every(k=>k.trim())&&typeof tol==='string'&&fields&&typeof fields==='object'&&!Array.isArray(fields)&&Object.values(fields).every(v=>typeof v==='string'),q.id+' · '+t('Check key and tolerance strings','检查主键和容差字符串'))
    return {...q,key,tol,fields}
  })
}
function mapping(tables){
  const seen=new Set()
  requireOK(Array.isArray(tables)&&tables.length&&tables.length<=8,t('Map 1–8 tables','请映射 1 至 8 张表'))
  for(const m of tables){
    requireOK(typeof m?.alias==='string'&&/^[A-Za-z_][A-Za-z_0-9]{0,62}$/.test(m.alias)&&!seen.has(m.alias.toLowerCase())&&typeof m.filename==='string',t('Use unique SQL identifiers (ASCII)','表名须唯一，使用英文字母、数字和下划线，不能以数字开头'))
    seen.add(m.alias.toLowerCase())
  }
  return tables
}
function plan(){
  const tables=mapping(Array.from($('tables').children,el=>({alias:value(el,'alias'),filename:el.file?.name??el.previous})))
  const cases=validate(Array.from($('cases').children,el=>({id:value(el,'id'),duck:value(el,'duck'),ch:value(el,'ch'),fix:value(el,'fix')||undefined,key:value(el,'key'),tol:value(el,'tol'),fields:JSON.parse(value(el,'fields'))})))
  return {format:'dc-plan/1',tables,cases}
}
function blob(data){return new Blob([JSON.stringify(data,null,2)],{type:'application/json'})}
function save(file,name){const a=node('a');a.download=name+'.json';a.href=URL.createObjectURL(file);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
$('config').onclick=()=>{try{const data=blob(plan());requireOK(data.size<=MiB,'Plan > 1 MiB');save(data,'plan')}catch(e){clear();say(e.message,'error')}}
$('load').onchange=action(async()=>{
  const file=$('load').files[0];$('load').value='';if(!file)return
  requireOK(file.size<=MiB,'Plan > 1 MiB');const data=JSON.parse(await file.text()),batch=Array.isArray(data)
  requireOK(batch||data?.format==='dc-plan/1',t('Invalid plan','无效方案'))
  const cases=validate(batch?data:data.cases)
  if(!batch)mapping(data.tables)
  resetTruth()
  if(!batch){const tables=data.tables;$('tables').replaceChildren();for(const m of tables)addTable(m.alias,m.filename)}
  $('cases').replaceChildren();for(const q of cases)addCase(q)
  say(batch?t('Cases loaded. Check result keys.','已导入用例，请核对主键。'):t('Select a file for each table.','请为每张表重新选择文件。'))
})
$('form').oninput=clear;$('addTable').onclick=()=>addTable();$('addCase').onclick=()=>addCase()
$('demo').onclick=()=>{
  resetTruth()
  $('tables').replaceChildren();$('cases').replaceChildren()
  addTable('visits','',new File(['id,dept,period,cost\n1,A,1,100\n2,A,1,200\n3,A,2,300\n4,B,1,120\n'],'visits.csv'))
  addTable('payments','',new File(['visit_id,amount\n1,20\n1,30\n2,60\n4,10\n'],'payments.csv'))
  const duck='SELECT dept, period, sum(cost) AS billed FROM visits GROUP BY dept, period'
  const join=' FROM visits v LEFT JOIN payments p ON v.id=p.visit_id GROUP BY dept, period'
  addCase({id:'fanout',key:'dept,period',duck,ch:'SELECT dept, period, sum(cost) AS billed'+join,fix:duck,fields:{billed:'0.01'}})
  const avg='SELECT dept, period, avg(p.amount) AS paid'+join
  addCase({id:'missing',key:'dept,period',duck:avg,ch:'SELECT dept, period, avg(coalesce(p.amount,0)) AS paid'+join,fix:avg})
}
function resetTruth(){clear();$('sources').hidden=true;$('runSample').hidden=true;$('truth').value='';$('truthFile').value='';$('acceptance').open=false}
$('resetTruth').onclick=resetTruth
$('truthFile').onchange=action(async()=>{
  const file=$('truthFile').files[0];$('truthFile').value=''
  if(!file)return
  $('truth').value='{}';$('acceptance').open=true
  requireOK(file.size<=MiB,'JSON > 1 MiB')
  const text=await file.text();JSON.parse(text);$('truth').value=text
})
function expected(config){
  const text=$('truth').value.trim()
  requireOK(new Blob([text]).size<=MiB,'JSON > 1 MiB')
  return checkTruth(JSON.parse(text),config)
}
$('exportTruth').onclick=()=>{
  try{const file=blob(expected(plan()));requireOK(file.size<=MiB,'JSON > 1 MiB');save(file,'expected')}
  catch(e){clear();say(e.message,'error')}
}
$('auditDemo').onclick=()=>{
  resetTruth();$('tables').replaceChildren();$('cases').replaceChildren()
  addTable('visits','',new File(['id,dept,cost\n1,A,100\n2,A,200\n3,B,300\n'],'visits.csv'))
  addTable('payments','',new File(['visit_id,amount\n1,20\n1,30\n2,60\n9,10\n'],'payments.csv'))
  const bad='SELECT dept, sum(cost) AS billed FROM visits v LEFT JOIN payments p ON v.id=p.visit_id GROUP BY dept'
  const good='SELECT dept, sum(cost) AS billed FROM visits GROUP BY dept'
  addCase({id:'bill',key:'dept',duck:bad,ch:bad,fix:good})
  $('truth').value=JSON.stringify({cases:[{id:'bill',expected:[{dept:'A',billed:'300'},{dept:'B',billed:'300'}],rules:[{column:'billed',min:'0',detail:['visits','cost']}]}],joins:[{parent:['visits','id'],child:['payments','visit_id']}]},null,2)
  $('acceptance').open=true
}
import {hospital,sample} from './hospital.mjs'
$('hospitalTitle').textContent=t('Hospital operations · synthetic data','医院运营 · 模拟数据')
$('hospitalHint').textContent=t('Loading replaces the current plan and expectations. Choose a sample, then Run all. Amounts in yuan.','载入将替换当前方案和预期值。选择样本后点击下方“运行全部”。金额单位为元。')
$('scenario').onchange=()=>{$('runSample').hidden=true}
$('runSample').textContent=t('Run current plan','运行当前方案')
$('runSample').onclick=()=>{$('run').click();$('status').scrollIntoView({block:'center'})}
$('scenario').add(new Option(t('All 8 templates','全部 8 项'),'all'))
for(const h of hospital)$('scenario').add(new Option(t(...h.title),h.id))
for(const [button,label] of [['clean',t('Load baseline','载入正常组')],['fault',t('Load faults','载入异常组')]]){
  $(button).textContent=label
  $(button).onclick=()=>{
    resetTruth();$('tables').replaceChildren();$('cases').replaceChildren();$('examples').replaceChildren()
    const cases=[],selected=$('scenario').value
    for(const h of hospital){
      if(selected!=='all'&&selected!==h.id)continue
      const {csv,query,check}=sample(h,button==='fault')
      addTable(h.id,'',new File([csv],h.id+'-'+button+'.csv'))
      addCase(query);cases.push(check)
      $('examples').append(node('b',t(...h.title)+' · '+h.id),node('p',t(...h.note)),node('pre',csv))
    }
    $('truth').value=JSON.stringify({cases},null,2)
    $('sampleTitle').textContent=label+' · '+$('scenario').selectedOptions[0].text+' · '+t('Original sample & assumptions','原始样本与口径')
    $('runSample').hidden=false;$('sources').hidden=false;$('sources').open=selected!=='all'
  }
}
const engines=['DuckDB','chDB']
function quality(joins){
  let problems=0,risks=0
  for(const j of joins){
    const panel=node('details');panel.open=true
    panel.append(node('summary',j.parent.join('.')+' → '+j.child.join('.')))
    j.sides.forEach((issues,i)=>{
      const risk=issues.filter(v=>v.rule==='fanout').length,n=issues.length-risk
      problems+=n;risks+=risk
      panel.append(node('p',engines[i]+t(` · Data issues ${n} · Fanout risks ${risk}`,` · 数据问题 ${n} · JOIN 放大风险 ${risk}`)))
      if(issues.length)panel.append(node('pre',JSON.stringify(issues.slice(0,100),null,2)))
    })
    panel.dataset.state=j.sides.some(x=>x.length)?'diff':'match';$('results').append(panel)
  }
  return {problems,risks}
}
function matrix(panel,audit,cells){
  if(cells.length){
    const box=node('div'),grid=node('table');box.className='scroll'
    const header=grid.insertRow()
    for(const h of [t('Key','主键'),t('Field','字段'),...engines,t('Expected','预期值')])header.append(node('th',h))
    for(const row of cells){
      const tr=grid.insertRow()
      for(const v of row)tr.append(node('td',v===undefined?'—':JSON.stringify(v)))
    }
    box.append(grid);panel.append(box)
  }
  const box=node('div'),grid=node('table');box.className='scroll'
  const header=grid.insertRow()
  for(const title of [t('Against expected','对照预期'),t('Differences','差异'),t('Tolerated','容差内'),t('Rule failures','违反规则')])header.append(node('th',title))
  audit.forEach((a,i)=>{
    const row=grid.insertRow()
    for(const v of [engines[i],a.differences.length,a.tolerated,a.violations.length])row.append(node('td',v))
  })
  box.append(grid);panel.append(box)
  audit.forEach((a,i)=>{
    if(a.differences.length||a.violations.length||a.totals.length)panel.append(node('pre',engines[i]+'\n'+JSON.stringify({...a,differences:a.differences.slice(0,100),violations:a.violations.slice(0,100)},null,2)))
  })
}
function display(record,cells){
  const {id,phase,error,changes,matched,tolerated}=record
  const panel=node('details'),name=id+' · '+(phase==='original'?t('Original','原始'):t('Rewrite','改写'))
  const empty=!error&&!matched&&!changes.length
  const text=error?t('Error','错误'):empty?t('Both empty','两端为空'):t(`Matched ${matched} · Tolerated ${tolerated} · Differences ${changes.length}`,`一致主键 ${matched} · 容差内 ${tolerated} · 差异 ${changes.length}`)
  panel.dataset.state=error?'error':empty||changes.length?'diff':'match'
  panel.append(node('summary',name+' · '+text))
  panel.open=!!error||!!changes?.length
  if(!error&&changes.length>100)panel.append(node('small',t('First 100 only. Download for all.','仅预览前 100 项，下载查看全部。')))
  if(error)panel.append(node('pre',error))
  else if(changes.length){
    const box=node('div'),grid=node('table');box.className='scroll'
    const header=grid.insertRow()
    for(const h of [t('Key','主键'),t('Column','字段'),'DuckDB','chDB'])header.append(node('th',h))
    for(const c of changes.slice(0,100)){
      const row=grid.insertRow()
      const values=['DuckDB','chDB'].map((side,i)=>c.only?(side===c.only?JSON.stringify(c.row):'—'):JSON.stringify(i?c.ch:c.duck))
      for(const cell of [JSON.stringify(c.id),c.column??t('Row','整行'),...values])row.append(node('td',cell))
    }
    box.append(grid);panel.append(box)
  }
  if(!error)panel.append(node('small',t('Rows · ','结果行数 · ')+record.counts.join(' / ')))
  if(record.audit){
    if(record.rejected){panel.dataset.state='diff';panel.open=true;panel.querySelector('summary').append(t(' · Acceptance failed',' · 业务验收未通过'))}
    matrix(panel,record.audit,cells)
  }
  $('results').append(panel)
}
$('run').onclick=action(async()=>{
  const config=plan(),tables=config.tables.map(({alias},i)=>({alias,file:$('tables').children[i].file}))
  const spec=$('truth').value.trim()?expected(config):null
  let total=0
  for(const {alias,file} of tables){
    requireOK(file?.size&&/\.(csv|parquet)$/i.test(file.name),alias+' · '+t('Select CSV or Parquet','请选择 CSV 或 Parquet'))
    total+=file.size
  }
  requireOK(total<=16*MiB,t('Files exceed 16 MiB','文件合计超过 16 MiB'))
  requireOK(blob(config).size<=MiB,'Plan > 1 MiB')
  say(t('Opening tables…','正在读取表…'))
  const engine=await start()
  try{
    const {sources,execute}=await register(engine,tables,t),records=[]
    const data={format:'dc-multi/1',time:new Date().toISOString(),versions:engine.versions,config,sources,records}
    const info=node('details');info.append(node('summary',t('Files and inferred types','文件与字段类型')),node('pre',JSON.stringify(sources,null,2)));$('results').append(info)
    const checks=spec?await inspect(spec,execute):null
    if(checks){
      data.acceptance={spec,joins:checks.joins,...quality(checks.joins)}
      $('results').append(node('small',t('First 100 findings per list. Download for all.','每类预览前 100 项，下载查看全部。')))
    }
    let bytes=blob(data).size
    for(const q of config.cases){
      for(const phase of q.fix?['original','rewrite']:['original']){
        const record={id:q.id,phase}
        let cells=[]
        say(q.id+' · '+phase)
        try{
          const queries=[q.duck,phase==='original'?q.ch:q.fix].map(s=>s.trim().replace(/;$/,''))
          const pair=await execute(queries)
          Object.assign(record,compare(...pair,q.key.split(',').map(k=>k.trim()),q.tol,q.fields),{counts:pair.map(x=>x.rows.length),outputs:pair.map(x=>x.meta)})
          if(checks){
            record.audit=checks.audit(pair,q)
            cells=checks.preview(pair,q,record.audit)
            record.rejected=record.audit.some(a=>a.differences.length||a.violations.length)
          }
        }catch(e){record.error=String(e.message||e)||'Error'}
        bytes+=blob(record).size
        requireOK(bytes<=16*MiB,'Report > 16 MiB')
        records.push(record);display(record,cells)
      }
    }
    if(checks){
      const a=data.acceptance
      a.rejected=records.filter(r=>r.rejected).length
      a.passed=!a.problems&&!records.some(r=>r.error||r.rejected||r.changes.length)
    }
    report=blob(data);requireOK(report.size<=16*MiB,'Report > 16 MiB')
    const failed=records.filter(r=>r.error).length,different=records.filter(r=>r.changes?.length).length
    say(t(`${records.length} checks · ${different} with differences · ${failed} errors`,`${records.length} 项对比 · ${different} 项有差异 · ${failed} 项错误`),failed?'error':different?'diff':'idle')
    if(checks){
      const a=data.acceptance
      const decision=a.passed?t('Passed','通过'):t('Failed','未通过')
      say($('status').textContent+'\n'+decision+t(` · Business failures ${a.rejected} · Data issues ${a.problems} · Fanout risks ${a.risks} (counts per engine summed)`,` · 业务不符 ${a.rejected} 项 · 数据问题 ${a.problems} 项 · 放大风险 ${a.risks} 项（按引擎分别计数）`),a.passed?'match':'diff')
    }
    $('save').disabled=false
  }finally{await engine.close()}
})
$('save').onclick=()=>save(report,'multi-report')
addTable('src');addCase({id:'check-1'});$('form').disabled=false
