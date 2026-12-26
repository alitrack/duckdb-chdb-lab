// Compare displayed decimal values without rounding keys or money through JS Number.
function decimal(s){
  const m=/^([+-]?)(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(s)
  if(!m||s.length>512||Math.abs(Number(m[4]||0))>512)throw Error('Invalid decimal / 数值无效 · '+s)
  return [BigInt(m[1]+m[2]+(m[3]||'')),Number(m[4]||0)-(m[3]?.length||0)]
}
function scaled(...items){
  const base=Math.min(...items.map(x=>x[1]))
  return items.map(([n,e])=>n*10n**BigInt(e-base))
}
function kind(type){
  const s=type.replace(/^Nullable\((.*)\)$/,'$1').toUpperCase()
  if(/^(U?(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|INT(8|16|32|64|128|256))|FLOAT(32|64)?|DOUBLE|DECIMAL\(.+\))$/.test(s))return 'number'
  if(['VARCHAR','STRING'].includes(s))return 'text'
  if(['BOOL','BOOLEAN'].includes(s))return 'bool'
  if(['DATE','DATE32'].includes(s))return 'date'
  if(['NOTHING','NULL'].includes(s))return 'null'
  throw Error('Cast to text / 请转为文本 · '+type)
}
export function compare(left,right,key,tolerance){
  const tol=decimal(tolerance)
  if(tol[0]<0n)throw Error('Tolerance ≥ 0 / 容差不能为负')
  const names=left.meta.map(m=>m.name),other=right.meta.map(m=>m.name)
  if(!names.includes(key))throw Error('Unknown key / 找不到主键 · '+key)
  if(new Set(names).size!==names.length||new Set(other).size!==names.length||other.length!==names.length||names.some(n=>!other.includes(n)))throw Error('Use matching unique aliases / 两端请使用相同且唯一的列名')
  const types=left.meta.map(m=>kind(m.type)),k=names.indexOf(key)
  function index({rows,meta},label){
    const positions=names.map(n=>meta.findIndex(m=>m.name===n))
    const kinds=positions.map(j=>kind(meta[j].type))
    const out=new Map()
    for(const row of rows){
      if(row.length!==names.length)throw Error('Row width / 列数异常')
      const values=positions.map((j,i)=>{
        const v=row[j]
        if(v!==null&&typeof v!=='string')throw Error('Unexpected value / 返回值异常')
        if(v!==null&&kinds[i]==='number')decimal(v)
        return v
      })
      const id=values[k]
      if(id===null||!id.trim()||out.has(id))throw Error(label+' · Empty or duplicate key / 空键或重复键 · '+id)
      out.set(id,values)
    }
    return {out,kinds}
  }
  const a=index(left,'DuckDB'),b=index(right,'chDB'),changes=[]
  let matched=0,tolerated=0
  for(const id of new Set([...a.out.keys(),...b.out.keys()])){
    const x=a.out.get(id),y=b.out.get(id)
    if(!x||!y){changes.push({id,only:x?'DuckDB':'chDB',row:x||y});continue}
    const before=changes.length
    for(const [i,column] of names.entries()){
      const l=x[i],r=y[i]
      if(l===r&&(l===null||types[i]===b.kinds[i]))continue
      if(i!==k&&l!==null&&r!==null&&types[i]==='number'&&b.kinds[i]==='number'){
        const [u,v,t]=scaled(decimal(l),decimal(r),tol)
        if(u===v)continue
        if((u>v?u-v:v-u)<=t){tolerated++;continue}
      }
      changes.push({id,column,duck:l,ch:r})
    }
    if(before===changes.length)matched++
  }
  return {names,matched,tolerated,changes}
}
