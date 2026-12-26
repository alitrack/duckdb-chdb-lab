export async function register(engine,tables,t){
  const [c,h]=engine.clients,ctes=[],sources=[]
  for(const [i,{alias,file}] of tables.entries()){
    if(!/^[A-Za-z_][A-Za-z_0-9]{0,62}$/.test(alias))throw Error('Invalid table / 表名无效')
    const parquet=/\.parquet$/i.test(file.name),name='input'+i+(parquet?'.parquet':'.csv')
    const bytes=new Uint8Array(await file.arrayBuffer())
    await h.putFile('/'+name,bytes.slice());await engine.db.registerFileBuffer(name,bytes)
    const duck=parquet?`read_parquet('${name}')`:`read_csv('${name}',header=true,delim=',')`
    await c.query(`CREATE VIEW "${alias}" AS SELECT * FROM ${duck}`)
    ctes.push(`"${alias}" AS (SELECT * FROM file('/${name}','${parquet?'Parquet':'CSVWithNames'}'))`)
  }
  const ch='WITH '+ctes.join(', ')+' '
  const describe=async s=>(await c.query('DESCRIBE '+s)).toArray().map(r=>({name:r.column_name,type:r.column_type}))
  // JSONCompactStrings renders SQL NULL as a printable string. Keep JSON null
  // and recover raw number tokens before JS rounding can change large keys.
  const click=async s=>JSON.parse((await h.query(ch+s+' SETTINGS output_format_json_quote_denormals=1','JSONCompact')).text(),(_,v,ctx)=>{
    if(typeof v==='boolean')return String(v)
    if(typeof v!=='number')return v
    if(!ctx?.source)throw Error(t('Update browser for lossless JSON','请升级浏览器以支持无损 JSON'))
    return ctx.source
  })
  for(const {alias,file} of tables){
    const inputs=[await describe(`"${alias}"`),(await click(`SELECT * FROM "${alias}" LIMIT 0`)).meta]
    sources.push({alias,file:file.name,inputs})
  }
  async function execute(queries){
    const meta=await describe(queries[0])
    const d=await c.query(`SELECT CAST(COLUMNS(*) AS VARCHAR) FROM (${queries[0]}\n) AS q LIMIT 10001`)
    const right=await click(`SELECT * FROM (${queries[1]}\n) AS q LIMIT 10001`)
    if(d.numRows>10000||right.data.length>10000||d.numCols>64||right.meta.length>64)throw Error(t('Result exceeds 10,000 rows or 64 columns','结果超过 10000 行或 64 列'))
    const cols=Array.from({length:d.numCols},(_,j)=>d.getChildAt(j))
    const rows=Array.from({length:d.numRows},(_,i)=>cols.map(col=>col.get(i)))
    return [{meta,rows},{meta:right.meta,rows:right.data}]
  }
  return {sources,execute}
}
