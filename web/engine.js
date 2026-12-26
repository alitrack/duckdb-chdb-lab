export async function start(){
  const d=await import('./vendor/duckdb-wasm.esm.js'),{AsyncChdb}=await import('./vendor/index.js')
  const asset=name=>new URL('vendor/'+name,location.href).href
  const db=new d.AsyncDuckDB(new d.ConsoleLogger(),new Worker(asset('duckdb-browser-eh.worker.js')))
  const [ch]=await Promise.all([AsyncChdb.create({moduleUrl:asset('st/chdb.mjs'),wasmUrl:asset('st/chdb.wasm')}),db.instantiate(asset('duckdb-eh.wasm'))])
  await db.open({});const c=await db.connect()
  const repo=new URL('./extensions',location.href).href.replaceAll("'","''")
  await c.query(`SET custom_extension_repository='${repo}'`)
  const versions=[(await c.query('SELECT version() AS v')).get(0).v,(await ch.query('SELECT version()','TSV')).text().trim()]
  return {db,clients:[c,ch],versions,close:()=>Promise.allSettled([db.terminate(),ch.terminate()])}
}
function value(v,t){
  if(typeof v==='bigint')v=Number(v)
  if(v===null||typeof v==='string'||typeof v==='boolean'||(Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER))return v
  throw Error(t('Unsupported value or range','不支持此值或超出安全范围'))
}
export async function query(k,engine,sql,t){
  sql=sql.trim().replace(/;$/,'').trim()
  if(!/^select\b/i.test(sql)||sql.includes(';'))throw Error(t('Enter one SELECT without internal semicolons','请输入一条 SELECT，内部不能含分号'))
  const limit=t('Limit exceeded (100 rows × 20 columns)','超出限制（100 行 × 20 列）')
  if(!k){
    const r=await engine.query(sql)
    if(r.schema.fields.some(f=>![1,2,3,5,6,7].includes(f.type.typeId)))throw Error(t('Cast dates and complex values to text','请将日期及复杂类型转成文本'))
    if(r.numRows>100||r.numCols>20)throw Error(limit)
    return {width:r.numCols,rows:Array.from({length:r.numRows},(_,i)=>Array.from({length:r.numCols},(_,j)=>value(r.getChildAt(j).get(i),t)))}
  }
  const opt='output_format_json_quote_64bit_integers=0,output_format_json_quote_denormals=1'
  const r=JSON.parse((await engine.query(sql+(/\bSETTINGS\b/i.test(sql)?', ':' SETTINGS ')+opt,'JSONCompact')).text())
  if(r.data.length>100||r.meta.length>20)throw Error(limit)
  if(r.meta.some(m=>!/^(Nullable\()?(U?Int(8|16|32|64)|Float(32|64)|Bool|String|Nothing|Decimal\(\d+, ?\d+\))\)?$/.test(m.type)))throw Error(t('Unsupported column type','不支持的列类型'))
  return {width:r.meta.length,rows:r.data.map(row=>row.map((v,j)=>{
    if(typeof v==='string'&&!r.meta[j].type.includes('String'))throw Error(t('Unsupported numeric output','不支持此数字输出'))
    return value(v,t)
  }))}
}
