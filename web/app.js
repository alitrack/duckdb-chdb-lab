const $=s=>document.querySelector(s), url=new URL(location.href)
let pref
try{pref=localStorage.getItem('dc-lang')}catch{}
const zh=(url.searchParams.get('lang')||pref)==='zh', t=(a,b)=>zh?b:a
const status=$('#status'), left=$('#duck'), right=$('#ch'), out=$('#out')
const say=(text,state='idle')=>{status.textContent=text;status.dataset.state=state}
const show=v=>v===null?'NULL':JSON.stringify(v)
let item, list, engines
function clear(){out.replaceChildren();say(t('Ready to compare','等待运行'))}
const topic=$('#topic'), kind=$('#kind')
const labels={money:t('Money','金额'),care:t('Healthcare','医疗统计'),time:t('Calendar','时间'),join:t('Joins','连接'),window:t('Windows','窗口'),text:t('Strings','字符串'),nested:t('Nested data','复杂类型'),errors:t('Edge cases','异常与边界')}
const modes={same:t('Same SQL · different values','相同 SQL · 值不同'),pair:t('Paired SQL · different values','不同写法 · 值不同'),equal:t('Matching values','值相同')}
const mode=i=>JSON.stringify(i.native[0])===JSON.stringify(i.native[1])?'equal':i.duck===i.ch?'same':'pair'
function filter(){
  let n=0
  for(const i of list){
    const visible=(!topic.value||topic.value===i.topic)&&(!kind.value||kind.value===mode(i))
    $('#case-'+i.id).hidden=!visible
    if(visible)n++
  }
  $('#total').textContent=t(`${n} cases · select to open`,`${n} 项 · 点击切换用例`)
  $('nav').scrollTo(0,0)
}
function choose(i){
  $('#mode').textContent=labels[i.topic]+' / '+modes[mode(i)]+t(' · original preset',' · 原始示例')
  $('#share').textContent=t('Copy case link','复制用例链接')
  item=i;clear();left.value=i.duck;right.value=i.ch
  url.hash=i.id;url.search='?lang='+t('en','zh');history.replaceState(null,'',url)
  $('h1').textContent=i.text[+zh];$('#why').textContent=i.text[2+Number(zh)]
  $('#number').textContent=`CASE  ${list.indexOf(i)+1} / ${list.length}`
  $('#fix').hidden=!i.fix
  $('#ref').textContent=['DuckDB 2.0.1','ClickHouse 26.12.8.12','chDB 26.12.1.1'].map((s,k)=>s.padEnd(24)+i.native[+!!k].map(show).join('   ')).join('\n')
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.id===`case-${i.id}`))
}
async function start(){
  const d=await import('./vendor/duckdb-wasm.esm.js'),{AsyncChdb}=await import('./vendor/index.js')
  const asset=name=>new URL('vendor/'+name,location.href).href
  const db=new d.AsyncDuckDB(new d.ConsoleLogger(),new Worker(asset('duckdb-browser-eh.worker.js')))
  const [ch]=await Promise.all([AsyncChdb.create({moduleUrl:asset('st/chdb.mjs'),wasmUrl:asset('st/chdb.wasm')}),db.instantiate(asset('duckdb-eh.wasm'))])
  await db.open({});const c=await db.connect()
  const repo=new URL('./extensions',location.href).href.replaceAll("'","''")
  await c.query(`SET custom_extension_repository='${repo}'`)
  $('#dv').textContent=(await c.query('SELECT version() AS v')).get(0).v
  $('#cv').textContent=(await ch.query('SELECT version()','TSV')).text().trim()
  return [c,ch]
}
function value(v){
  if(typeof v==='bigint')v=Number(v)
  if(v===null||typeof v==='string'||typeof v==='boolean'||(Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER))return v
  throw Error(t('Unsupported value or range','不支持此值或超出安全范围'))
}
async function query(k,engine,sql){
  sql=sql.trim().replace(/;$/,'').trim()
  if(!/^select\b/i.test(sql)||sql.includes(';'))throw Error(t('Enter one SELECT without internal semicolons','请输入一条 SELECT，内部不能含分号'))
  const limit=t('Limit exceeded (100 rows × 20 columns)','超出限制（100 行 × 20 列）')
  if(!k){
    const r=await engine.query(sql)
    if(r.schema.fields.some(f=>![1,2,3,5,6,7].includes(f.type.typeId)))throw Error(t('Cast dates and complex values to text','请将日期及复杂类型转成文本'))
    if(r.numRows>100||r.numCols>20)throw Error(limit)
    return {width:r.numCols,rows:Array.from({length:r.numRows},(_,i)=>Array.from({length:r.numCols},(_,j)=>value(r.getChildAt(j).get(i))))}
  }
  const opt='output_format_json_quote_64bit_integers=0,output_format_json_quote_denormals=1'
  const r=JSON.parse((await engine.query(sql+(/\bSETTINGS\b/i.test(sql)?', ':' SETTINGS ')+opt,'JSONCompact')).text())
  if(r.data.length>100||r.meta.length>20)throw Error(limit)
  if(r.meta.some(m=>!/^(Nullable\()?(U?Int(8|16|32|64)|Float(32|64)|Bool|String|Nothing|Decimal\(\d+, ?\d+\))\)?$/.test(m.type)))throw Error(t('Unsupported column type','不支持的列类型'))
  return {width:r.meta.length,rows:r.data.map(row=>row.map((v,j)=>{
    if(typeof v==='string'&&!r.meta[j].type.includes('String'))throw Error(t('Unsupported numeric output','不支持此数字输出'))
    return value(v)
  }))}
}
function compare(results){
  const height=Math.max(...results.map(r=>r.rows.length)),width=Math.max(...results.map(r=>r.width))
  let count=0
  for(const [k,r] of results.entries()){
    const box=document.createElement('div');box.className='scroll'
    const table=document.createElement('table'),head=table.insertRow()
    for(let j=0;j<=width;j++){
      const th=document.createElement('th');th.textContent=j?`#${j}`:['DuckDB','chDB'][k]+` · ${r.rows.length}×${r.width}`;head.append(th)
    }
    for(let i=0;i<height;i++){
      const tr=table.insertRow();tr.insertCell().textContent=i+1
      for(let j=0;j<width;j++){
        const cell=tr.insertCell(),v=r.rows[i]?.[j]
        cell.textContent=v===undefined?'—':show(v)
        if(v!==results[1-k].rows[i]?.[j]){cell.className='diff';if(!k)count++}
      }
    }
    box.append(table);out.append(box)
  }
  if(count)say(t(`${count} differing cells`,`${count} 个单元格不同`),'diff')
  else if(results[0].width!==results[1].width)say(t('Column counts differ','列数不同'),'diff')
  else say(t('Values match','结果值一致'),'same')
}
async function run(){
  const controls=document.querySelectorAll('button,textarea');controls.forEach(e=>e.disabled=true)
  out.replaceChildren();say(engines?t('Running…','执行中…'):t('Loading WASM · 185 MiB unpacked…','加载 WASM 中，解压后约 185 MiB…'),'busy')
  try{
    engines??=await start()
    const all=await Promise.allSettled(engines.map((e,k)=>query(k,e,[left,right][k].value)))
    const errors=all.map((r,k)=>r.status==='rejected'?['DuckDB','chDB'][k]+' · '+r.reason:'').filter(Boolean)
    if(errors.length)throw Error(errors.join('\n'))
    compare(all.map(r=>r.value))
  }catch(e){out.replaceChildren();say(t('Comparison failed · ','对比失败 · ')+e.message,'error')}
  finally{controls.forEach(e=>e.disabled=false)}
}
async function init(){
  document.documentElement.lang=t('en','zh-CN');document.title=t('SQL Lab','SQL 实验室')+' · DuckDB × chDB'
  $('#run').textContent=t('▶ Run both','▶ 两端运行');$('#reset').textContent=t('Reset','重置')
  $('#fix').textContent=t('Run preset rewrite','运行预设改写');$('#share').textContent=t('Copy case link','复制用例链接')
  $('summary').textContent=t('Native reference · original example only','原生实测记录 · 仅对应原始示例')
  $('#limits').textContent=t('Trusted small SELECTs only. Values by position, up to 100 × 20. Use ORDER BY. Rewrites reset both editors. Links omit edits.','仅执行可信的小型 SELECT。按位置比值，上限 100 行 × 20 列。请显式排序。预设改写重置两侧，链接不含编辑内容。')
  $('#lang').textContent=t('中文','English');$('#lang').onclick=()=>{
    const next=t('zh','en');try{localStorage.setItem('dc-lang',next)}catch{}
    url.search='?lang='+next;location.href=url.href
  }
  list=await (await fetch('./cases.json')).json()
  for(const [k,i] of list.entries()){
    const b=document.createElement('button');b.id='case-'+i.id;b.textContent=String(k+1).padStart(2,'0')+'　'+i.text[+zh];b.onclick=()=>choose(i);$('nav').append(b)
  }
  for(const [el,name,values] of [[topic,t('All topics','全部主题'),labels],[kind,t('All comparisons','全部对比'),modes]]){
    el.setAttribute('aria-label',name);el.add(new Option(name,''))
    for(const [key,text] of Object.entries(values))el.add(new Option(text,key))
    el.onchange=filter
  }
  filter()
  choose(list.find(i=>'#'+i.id===location.hash)||list[0])
  const selected=$('#case-'+item.id),nav=$('nav')
  const a=selected.getBoundingClientRect(),b=nav.getBoundingClientRect()
  nav.scrollTo(a.left-b.left,a.top-b.top)
  left.oninput=right.oninput=clear
  $('#run').onclick=run;$('#reset').onclick=()=>choose(item)
  $('#fix').onclick=()=>{choose(item);right.value=item.fix;run()}
  $('#share').onclick=async()=>{const link=url.href;try{await navigator.clipboard.writeText(link);$('#share').textContent=t('Copied ✓','已复制 ✓')}catch{prompt(t('Copy link','复制链接'),link)}}
}
init().catch(e=>say(String(e),'error'))
