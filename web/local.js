import {start} from './engine.js'
import {compare} from './compare.mjs'
const $=id=>document.getElementById(id),url=new URL(location.href)
let pref,file,download
try{pref=localStorage.getItem('dc-lang')}catch{}
const zh=(url.searchParams.get('lang')||pref)==='zh',t=(a,b)=>zh?b:a
const labels={home:t('← Queries','← 单条对比'),lang:t('中文','English'),title:t('Compare a local file','本地文件对比'),
  hint:t('Choose a CSV with headers or Parquet. Both engines read it as src. Return the same column names and one unique key per row.','选择带表头的 CSV 或 Parquet。两端都用 src 查询文件，结果列名须相同，每行须有唯一主键。'),
  sample:t('Try synthetic discharges','试用模拟出院数据'),keyLabel:t('Result key','结果主键'),tolLabel:t('Absolute tolerance','绝对容差'),run:t('Compare','运行对比'),save:t('Export JSON','导出 JSON'),
  limits:t('Local processing · 16 MiB per file · 10,000 rows × 64 columns per result · 16 MiB per report. Use trusted SQL and de-identified data. CSV inference may change codes. Switching language resets the page.',
  '浏览器本地处理 · 文件上限 16 MiB · 每端结果最多 10000 行 × 64 列 · 报告上限 16 MiB。仅用可信 SQL 和脱敏数据。CSV 自动推断可能改变编码值。切换语言将清空本页。')}
for(const [id,text] of Object.entries(labels))$(id).textContent=text
document.documentElement.lang=t('en','zh-CN');document.title='SQL Lab · '+labels.title
$('home').href='./?lang='+t('en','zh')
$('lang').onclick=()=>{const lang=t('zh','en');try{localStorage.setItem('dc-lang',lang)}catch{}url.searchParams.set('lang',lang);location.href=url}
const limit=16*1024*1024
function clear(){
  download=null;$('save').disabled=true;$('results').replaceChildren();$('status').textContent='';$('status').dataset.state='idle'
}
function choose(next){
  clear();file=next;$('schema').replaceChildren();$('source').textContent=file?.name||''
  $('duck').value=$('ch').value='SELECT * FROM src';$('key').value='id';$('tol').value='0'
}
$('file').onchange=e=>choose(e.target.files[0])
$('sample').onclick=()=>{
  $('file').value='';choose(new File(['id,dept,cost,drug,days\n1,内科,100,20,3\n2,外科,200,60,5\n3,内科,300,40,7\n'],'demo.csv'))
  $('key').value='dept'
  $('duck').value=$('ch').value='SELECT dept, count(*) AS visits, avg(cost) AS mean_cost,\n  sum(drug) / sum(cost) AS drug_ratio, avg(days) AS mean_days\nFROM src GROUP BY dept'
}
for(const id of ['duck','ch','key','tol'])$(id).oninput=clear
function node(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
function table(parent,headers,rows){
  const box=node('div',''),grid=node('table','');box.className='scroll'
  for(const [i,row] of [headers,...rows].entries()){
    const tr=grid.insertRow();for(const s of row)tr.append(node(i?'td':'th',s??'NULL'))
  }
  box.append(grid);parent.append(box)
}
function schema(parent,title,[a,b]){
  parent.append(node('h2',title))
  const types=cols=>new Map(cols.map(({name,type})=>[name,type])),x=types(a),y=types(b)
  table(parent,[t('Column','字段'),'DuckDB','chDB'],Array.from(new Set([...x.keys(),...y.keys()]),n=>[n,x.get(n)||'—',y.get(n)||'—']))
}
function sql(id){
  const s=$(id).value.trim().replace(/;$/,'').trim()
  if(!/^select\b/i.test(s)||s.includes(';'))throw Error(t('One SELECT per side','两端各输入一条 SELECT'))
  return s
}
async function execute(engine,bytes,parquet,queries){
  const [c,h]=engine.clients,name=parquet?'input.parquet':'input.csv'
  await h.putFile('/'+name,bytes.slice());await engine.db.registerFileBuffer(name,bytes)
  const duck=parquet?`read_parquet('${name}')`:`read_csv('${name}',header=true,delim=',')`
  const ch=`WITH src AS (SELECT * FROM file('/${name}','${parquet?'Parquet':'CSVWithNames'}')) `
  const describe=async s=>(await c.query('DESCRIBE '+s)).toArray().map(r=>({name:r.column_name,type:r.column_type}))
  // JSONCompactStrings renders SQL NULL as a printable string. Keep JSON null
  // and recover raw number tokens before JS rounding can change large keys.
  const click=async s=>JSON.parse((await h.query(ch+s+' SETTINGS output_format_json_quote_denormals=1','JSONCompact')).text(),(_,v,ctx)=>{
    if(typeof v==='boolean')return String(v)
    if(typeof v!=='number')return v
    if(!ctx?.source)throw Error(t('Update browser for lossless JSON','请升级浏览器以支持无损 JSON'))
    return ctx.source
  })
  await c.query('CREATE VIEW src AS SELECT * FROM '+duck)
  const inputs=[await describe('src'),(await click('SELECT * FROM src LIMIT 0')).meta]
  schema($('schema'),t('Source types','文件字段类型'),inputs)
  const meta=await describe(queries[0])
  const d=await c.query(`SELECT CAST(COLUMNS(*) AS VARCHAR) FROM (${queries[0]}\n) AS q LIMIT 10001`)
  const right=await click(`SELECT * FROM (${queries[1]}\n) AS q LIMIT 10001`)
  if(d.numRows>10000||right.data.length>10000||d.numCols>64||right.meta.length>64)throw Error(t('Result exceeds 10,000 rows or 64 columns','结果超过 10000 行或 64 列'))
  const cols=Array.from({length:d.numCols},(_,j)=>d.getChildAt(j))
  const rows=Array.from({length:d.numRows},(_,i)=>cols.map(col=>col.get(i)))
  return {inputs,pair:[{meta,rows},{meta:right.meta,rows:right.data}]}
}
$('run').onclick=async()=>{
  clear();$('schema').replaceChildren()
  const controls=document.querySelectorAll('input,textarea,button:not(#save)')
  controls.forEach(el=>el.disabled=true)
  let engine
  try{
    if(!file||!file.size||file.size>limit||! /\.(csv|parquet)$/i.test(file.name))throw Error(t('Select a non-empty CSV or Parquet up to 16 MiB','请选择非空且不超过 16 MiB 的 CSV 或 Parquet'))
    const queries=[sql('duck'),sql('ch')],key=$('key').value.trim(),tolerance=$('tol').value.trim()
    $('status').textContent=t('Reading both engines…','正在两端读取…')
    engine=await start()
    const {inputs,pair}=await execute(engine,new Uint8Array(await file.arrayBuffer()),/\.parquet$/i.test(file.name),queries)
    const outputs=pair.map(r=>r.meta),counts=pair.map(r=>r.rows.length),out=$('results')
    schema(out,t('Result types','结果字段类型'),outputs)
    for(const [i,{meta,rows}] of pair.entries()){
      const panel=node('details','');panel.append(node('summary',['DuckDB','chDB'][i]+t(' · first 20 of ',' · 前 20 行预览，共 ')+rows.length))
      table(panel,meta.map(m=>m.name),rows.slice(0,20).map(row=>row.map(v=>JSON.stringify(v))));out.append(panel)
    }
    const result=compare(...pair,key,tolerance),n=result.changes.length
    const blob=new Blob([JSON.stringify({file:file.name,versions:engine.versions,queries,key,tolerance,inputs,outputs,counts,...result})],{type:'application/json'})
    if(blob.size>limit)throw Error(t('Report exceeds 16 MiB','报告超过 16 MiB'))
    const {matched,tolerated}=result
    $('status').textContent=engine.versions.join(' × ')+t(` · Matched keys ${matched} · Within tolerance ${tolerated} · Differences ${n}`,` · 一致主键 ${matched} · 容差内单元格 ${tolerated} · 差异 ${n}`)
    if(!counts.some(Boolean))$('status').textContent+=t(' · Both results empty',' · 两端结果都为空')
    $('status').dataset.state=n?'diff':matched?'match':'idle'
    if(n){out.append(node('h2',t('Differences · first 100, export for all','差异 · 预览前 100 项，导出可查看全部')))
      table(out,[key,t('Field','字段'),'DuckDB','chDB'],result.changes.slice(0,100).map(c=>[c.id,c.column??t('Whole row','整行'),...['DuckDB','chDB'].map((side,i)=>c.only?(c.only===side?JSON.stringify(c.row):'—'):JSON.stringify(i?c.ch:c.duck))]))}
    download=blob;$('save').disabled=false
  }catch(e){$('status').textContent=e.message;$('status').dataset.state='error'}
  finally{try{await engine?.close()}finally{controls.forEach(el=>el.disabled=false)}}
}
$('save').onclick=()=>{
  const a=node('a','');a.href=URL.createObjectURL(download);a.download='differences.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('workspace').disabled=false
