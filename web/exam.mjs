import {decimal,scaled,kind} from './compare.mjs'

const visits='visit,patient,admitted,discharged,cost\n'
const lines='visit,performed,ordered,category,amount\n'
export const fixtures=[
  {name:'A',visits:visits+`1,11,20251230,20260101,100
2,11,20260105,20260108,200
3,12,20260128,20260131,300
4,13,20251231,20260201,
`,lines:lines+`1,A,B,drug,100
2,A,A,service,100
2,B,B,drug,100
3,B,B,service,320
3,B,B,service,-20
`},
  {name:'B',visits:visits+`1,21,20260101,20260102,80
2,21,20260103,20260105,120
3,21,20260131,20260201,200
4,22,20251231,20260202,
5,23,20260202,20260203,0
`,lines:lines+`1,A,B,drug,60
1,A,A,service,20
2,A,A,service,20
2,B,B,drug,100
3,B,B,drug,20
3,B,B,service,190
3,B,B,service,-10
5,B,B,service,0
`}
]
const q=(id,title,prompt,expected,bad,good,tol='0')=>({id,title,prompt,expected,bad,good,tol})
const total='SELECT sum(cost) AS metric FROM visits'
const net='SELECT sum(amount) AS metric FROM lines'
const ratio="sum(CASE WHEN category='drug' THEN amount ELSE 0 END) / sum(amount)"
const jan=' BETWEEN 20260101 AND 20260131'
export const questions=[
  q('join',['Join fanout','关联放大'],['Sum each billed visit once, across all dates.','汇总所有日期的已计费住院费用，每次住院只计一次。'],['600','400'],
    total+' v JOIN lines l ON v.visit=l.visit',total+' WHERE cost IS NOT NULL'),
  q('denominator',['Denominator','分母选择'],['Mean cost per billed visit.','计算已计费住院的次均费用。'],['200','100'],
    'SELECT sum(amount) / count(*) AS metric FROM lines','SELECT avg(cost) AS metric FROM visits','0.000000000001'),
  q('distinct',['Counting unit','去重粒度'],['Count visits, including repeat admissions and unbilled visits.','统计全部住院人次，含再次入院及未计费记录。'],['4','5'],
    'SELECT count(DISTINCT patient) AS metric FROM visits','SELECT count(DISTINCT visit) AS metric FROM visits'),
  q('date',['Date field','统计日期'],['Count January 2026 discharges.','统计 2026 年 1 月出院人次。'],['3','2'],
    'SELECT count(*) AS metric FROM visits WHERE admitted'+jan,'SELECT count(*) AS metric FROM visits WHERE discharged'+jan),
  q('null',['Missing values','缺失值'],['Count visits with a recorded cost, including any recorded zero.','统计有费用记录的住院人次，已记录的零元也计入。'],['3','4'],
    'SELECT count(coalesce(cost,0)) AS metric FROM visits','SELECT count(cost) AS metric FROM visits'),
  q('refund',['Refunds','退款处理'],['Sum signed charges including refunds.','计算含退款的净收入。'],['600','400'],net+' WHERE amount>0',net),
  q('department',['Attribution','科室归属'],['Net revenue performed by A.','按执行科室计算 A 科室净收入。'],['200','100'],
    net+" WHERE ordered='A'",net+" WHERE performed='A'"),
  q('weight',['Aggregation','汇总权重'],['Hospital drug share as a fraction of net revenue.','全院药费占净收入的比例，返回小数。'],['0.3333333333333333','0.45'],
    `SELECT avg(r) AS metric FROM (SELECT ${ratio} AS r FROM lines GROUP BY performed) AS depts`,
    `SELECT ${ratio} AS metric FROM lines`,'0.000000000001')
]

function near(a,b,tol){
  const [x,y,t]=scaled(decimal(a),decimal(b),decimal(tol))
  return (x>y?x-y:y-x)<=t
}
export function judge(pair,expected,tol){
  if(pair.some(x=>x.rows.length!==1||x.meta.length!==1||x.meta[0].name!=='metric'))return {status:'shape'}
  const [duck,ch]=pair.map(x=>x.rows[0][0])
  if(pair.some(x=>kind(x.meta[0].type)!=='number')||duck===null||ch===null)return {status:'shape',duck,ch}
  const status=!near(duck,ch,tol)?'split':near(duck,expected,tol)&&near(ch,expected,tol)?'pass':'wrong'
  return {duck,ch,status}
}
