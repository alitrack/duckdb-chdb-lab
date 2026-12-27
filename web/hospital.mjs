// Independent controls for small, fixed synthetic ledgers. Monetary units are yuan.
const total = "SELECT 'all' AS id, "
const whole = {integer:true}
const jan = ' BETWEEN 20260101 AND 20260131'
export const hospital = [
  {
    id:'exits', title:['Discharges','出院人次'],
    note:['Count January discharge rows once per encounter. Duplicate visit 1.', '按一住院号一行统计 1 月出院人次。异常组重复住院号 1。'],
    csv:'visit,discharged\n1,20260101\n2,20260131\n3,20260201', extra:'1,20260101',
    sql:total+'count(*) AS metric, count(DISTINCT visit) AS unique_visits FROM exits WHERE discharged'+jan,
    expected:[{id:'all',metric:'2',unique_visits:'2'}], rule:whole
  },
  {
    id:'meanfee', title:['Cost per discharge','次均费用'],
    note:['Net cost per distinct visit. A repeated line doubles one bill. Zero visits yield NULL.', '净费用除以去重住院人次，零分母返回空值。异常组重复一笔费用。'],
    csv:'visit,line_id,amount\n1,11,200\n2,12,200', extra:'1,11,200',
    sql:total+'sum(amount) / nullif(count(DISTINCT visit),0) AS metric FROM meanfee', value:'200'
  },
  {
    id:'drugs', title:['Drug share','药费占比'],
    note:['Net drug charges divided by total net charges. Omit a refund of 50.', '药品净额除以全部净收入，结果为小数。异常组漏记 50 元药品退款。'],
    csv:'category,amount\ndrug,200\nother,300\ndrug,-50', removeLast:true,
    sql:total+"sum(CASE WHEN category='drug' THEN amount ELSE 0 END) / nullif(sum(amount),0) AS metric FROM drugs", value:'0.3333333333333333',tol:'0.000000000001',rule:{max:'1'}
  },
  {
    id:'stays', title:['Length of stay','平均住院日'],
    note:['Full recorded days for January discharges, including December admissions. Omit one duration.', '按 1 月出院统计完整住院天数，含跨月入院。异常组漏填一人的天数，另核对有效人数。'],
    csv:'admitted,discharged,days_in\n20251230,20260103,4\n20260129,20260131,2\n20260130,20260204,5',
    change:['0131,2','0131,'],
    sql:total+'avg(days_in) AS metric, count(days_in) AS measured FROM stays WHERE discharged'+jan,
    expected:[{id:'all',metric:'3',measured:'2'}]
  },
  {
    id:'revenue', title:['Department revenue','科室收入'],
    note:['Group drug and service charges by performing department. Move 100 from A to B without changing the total.', '药品与服务按执行科室汇总。异常组将 A 的 100 元记入 B，全院总额不变。'],
    csv:'dept,category,amount\nA,drug,100\nA,service,50\nB,service,200',change:['A,drug','B,drug'],
    sql:'SELECT dept AS id, sum(amount) AS metric FROM revenue GROUP BY dept',
    expected:[{id:'A',metric:'150'},{id:'B',metric:'200'}],rule:{detail:['revenue','amount']}
  },
  {
    id:'charges', title:['Charge lines','费用明细'],
    note:['Net charges include refunds. Repeat line 11 under an unknown visit. The visit register contains 1 and 2.', '费用含负数退款。异常组重复收费号 11 并挂在无效住院号 0 下。本例住院登记仅含 1、2。'],
    csv:'line_id,visit,amount\n11,1,100\n12,2,70\n13,2,-20',extra:'11,0,100',
    sql:total+'sum(amount) AS metric, count(*) - count(DISTINCT line_id) AS duplicates, sum(CASE WHEN visit IS NULL OR visit NOT IN (1,2) THEN 1 ELSE 0 END) AS unmatched FROM charges',
    expected:[{id:'all',metric:'150',duplicates:'0',unmatched:'0'}],rule:{detail:['charges','amount']}
  },
  {
    id:'claims',title:['Insurance payments','医保结算'],
    note:['Sum signed payments by visit. Drop the reversal before resettlement.', '同次住院多次结算按带符号金额合计。异常组保留重结算，漏记原结算的冲正。'],
    csv:'visit,event_id,amount\n1,11,100\n1,12,90\n1,13,-100',removeLast:true,
    sql:'SELECT visit AS id, sum(amount) AS metric FROM claims GROUP BY visit',expected:[{id:'1',metric:'90'}]
  },
  {
    id:'monthly',title:['Monthly reconciliation','月度报表'],
    note:['January daily entries must match the signed-off monthly total. Shift the last day into February.', '1 月日报合计与已核定的月报核对。异常组把月末一笔移到 2 月。'],
    csv:'posted,amount\n20260101,100\n20260131,80\n20260201,50',change:['20260131','20260202'],
    sql:total+'sum(amount) AS metric FROM monthly WHERE posted'+jan,value:'180'
  }
]

export function sample(h,fault){
  let csv=h.csv
  if(fault){
    if(h.extra)csv+='\n'+h.extra
    else if(h.removeLast)csv=csv.slice(0,csv.lastIndexOf('\n'))
    else csv=csv.replace(...h.change)
  }
  const {id,sql}=h
  return {csv:csv+'\n',query:{id,key:'id',duck:sql,ch:sql,tol:h.tol??'0'},
    check:{id,expected:h.expected??[{id:'all',metric:h.value}],rules:[{column:'metric',min:'0',...h.rule}]}}
}
