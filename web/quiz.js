import {start} from './engine.js'
import {register} from './files.js'
import {fixtures,questions,judge} from './exam.mjs'
const $=s=>document.querySelector(s),url=new URL(location.href)
let pref,report
try{pref=localStorage.getItem('dc-lang')}catch{}
const zh=(url.searchParams.get('lang')||pref)==='zh',t=(a,b)=>zh?b:a
const language=t('en','zh')
document.documentElement.lang=t('en','zh-CN')
document.title=$('h1').textContent=t('Grade 8 hospital queries','医院运营 SQL 判卷 · 8 题')
$('#back').href='index.html?lang='+language
$('#back').textContent=t('Lab','实验室')
$('#lang').textContent=t('中文','English')
$('#lang').onclick=()=>{
  const next=t('zh','en')
  try{localStorage.setItem('dc-lang',next)}catch{}
  url.searchParams.set('lang',next);location.href=url
}
$('#intro').textContent=t('Edit a trusted SELECT for both engines. Return one numeric cell named metric. Each question earns one point if both engines agree and match the expected value on both synthetic datasets. Loading presets or switching language resets edits.','每题可编辑一条两端共用的 SELECT，只运行可信 SQL，返回一行一列数值，列名为 metric。两组模拟数据上两端均一致且符合预期得 1 分。载入示例或切换语言会重置编辑。')
$('#source').textContent=t('View fixtures A and B · yuan, YYYYMMDD, blank cost means unbilled','查看模拟数据 A、B · 单位元，日期 YYYYMMDD，费用留空表示未计费')
$('#csv').textContent=fixtures.map(f=>`${f.name} · visits\n${f.visits}\n${f.name} · lines\n${f.lines}`).join('\n')
$('#fault').textContent=t('Load faulty SQL','载入错误 SQL')
$('#correct').textContent=t('Load reference SQL','载入参考 SQL')
$('#run').textContent=t('Grade all','全部判卷')
$('#save').textContent=t('Download JSON','下载判卷报告')
const labels={pass:t('Pass','通过'),wrong:t('Wrong value','数值错误'),split:t('Engines disagree','两端分歧'),shape:t('Expected one numeric metric','需单个数值 metric'),error:t('Query or grading error','执行或判卷错误')}
const cards=questions.map((q,i)=>{
  const box=document.createElement('section'),title=document.createElement('h2'),sql=document.createElement('textarea'),result=document.createElement('output')
  title.textContent=`${i+1} · ${t(...q.title)}　${t(...q.prompt)}`
  sql.className='answer';sql.spellcheck=false;sql.setAttribute('aria-label',title.textContent)
  box.append(title,sql,result);$('#items').append(box)
  return {q,sql,result}
})
function clear(){
  report=null;$('#save').disabled=true;$('#status').textContent=''
  for(const {result} of cards){result.textContent='';delete result.dataset.grade}
}
function load(key){clear();for(const {q,sql} of cards)sql.value=q[key]}
$('#fault').onclick=()=>load('bad');$('#correct').onclick=()=>load('good')
$('#items').oninput=clear
$('#run').onclick=async()=>{
  clear();$('fieldset').disabled=true
  const items=cards.map(({q,sql})=>({id:q.id,sql:sql.value.trim().replace(/;$/,''),tolerance:q.tol,runs:[]}))
  const versions=[]
  try{
    for(const [i,f] of fixtures.entries()){
      $('#status').textContent=t('Running ','正在运行 ')+f.name
      const engine=await start()
      try{
        versions.push(engine.versions)
        const tables=['visits','lines'].map(alias=>({alias,file:new File([f[alias]],alias+'.csv')}))
        const {execute}=await register(engine,tables,t)
        for(const [j,item] of items.entries()){
          const expected=questions[j].expected[i],run={fixture:f.name,expected}
          try{
            if(!/^select\b/i.test(item.sql)||item.sql.includes(';'))throw Error(t('One SELECT only','仅限一条 SELECT'))
            Object.assign(run,judge(await execute([item.sql,item.sql]),expected,item.tolerance))
          }catch(e){run.status='error';run.message=String(e.message||e)}
          item.runs.push(run)
        }
      }finally{await engine.close()}
    }
    let score=0
    for(const [i,item] of items.entries()){
      const {result}=cards[i]
      item.passed=item.runs.length===fixtures.length&&item.runs.every(r=>r.status==='pass')
      if(item.passed)score++
      result.dataset.grade=item.passed?'pass':'fail'
      result.textContent=item.runs.map(r=>`${r.fixture} · ${labels[r.status]} · DuckDB ${r.duck??'—'} · chDB ${r.ch??'—'} · ${t('Expected','预期')} ${r.expected} ${r.message??''}`).join('\n')
    }
    report={format:'dc-quiz/1',versions,fixtures,items,score,total:items.length}
    $('#status').textContent=t('Score ','得分 ')+score+' / '+items.length
    $('#save').disabled=false
  }catch(e){clear();$('#status').textContent=String(e.message||e)}
  finally{$('fieldset').disabled=false}
}
$('#save').onclick=()=>{
  const a=document.createElement('a');a.download='sql-quiz.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
load('bad');$('fieldset').disabled=false
