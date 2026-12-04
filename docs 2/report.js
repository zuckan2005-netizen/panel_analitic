'use strict';

const reportMetrics = {
  ...met,
  tfp_growth: {label: 'Рост TFP', long: 'Рост совокупной производительности', unit: '%'}
};
const reportOutcomes = {gdp_growth: 'gdp', inflation: 'prices', unemp: 'unemp', tfp_growth: 'tfp'};
const reportPolicy = ['tariff_wm_ip', 'gta_total'];
const reportSelection = new Set(primary);
const reportWdi = {
  tariff_wm_ip: 'TM.TAX.MRCH.WM.AR.ZS', gdp_growth: 'NY.GDP.MKTP.KD.ZG',
  inflation: 'FP.CPI.TOTL.ZG', unemp: 'SL.UEM.TOTL.ZS', emp_pop: 'SL.EMP.TOTL.SP.ZS'
};
let reportScenario = null;
let reportBusy = false;
let generatedReport = null;
let reportLibraryPromise;

function enterReport() {
  reportScenario = null;
  if (S.page === 'sim') {
    reportScenario = {iso:S.iso, year:S.year, shock:S.shock, h:S.simh};
    S.h = S.simh;
    S.spec = 'lp';
    S.start = Math.min(S.start, S.year);
    S.end = Math.max(S.end, S.year);
    reportSelection.add(Object.keys(reportOutcomes).find(k => reportOutcomes[k] === S.simout));
  }
  if (S.page === 'lab') {
    reportSelection.add(Object.keys(reportOutcomes).find(k => reportOutcomes[k] === S.outcome));
    reportSelection.add(S.spec === 'gtaLp' ? 'gta_total' : 'tariff_wm_ip');
  }
  if (S.page === 'overview') reportSelection.add(S.metric);
  if (S.page === 'macro' || S.page === 'compare') reportSelection.add(S.macro);
}

function reportInputs() {
  const scenario = reportScenario && reportScenario.iso === S.iso && reportScenario.year >= S.start &&
    reportScenario.year <= S.end && S.spec === 'lp' ? reportScenario : null;
  return {iso:S.iso, from:S.start, to:S.end, keys:Object.keys(reportMetrics).filter(k=>reportSelection.has(k)),
    spec:S.spec, horizon:S.h, scenario};
}

function reportSeries(key, obs) {
  const values = obs.map(r => finite(r[key]) ? r[key] : null);
  const known = values.filter(finite);
  const first = values[0], last = values.at(-1);
  return {key, ...reportMetrics[key], values, first, last, n:known.length,
    delta:values.length > 1 && finite(first) && finite(last) ? last-first : null,
    missing:obs.filter((_,i)=>values[i]===null).map(r=>r.year),
    imputed:key==='tariff_wm_ip'?obs.filter(r=>r.tariff_imputed===1).map(r=>r.year):[]};
}

function reportCorrelation(a, b) {
  const pairs=a.values.map((x,i)=>[x,b.values[i]]).filter(([x,y])=>finite(x)&&finite(y));
  const n=pairs.length;
  let r=null, reason='';
  if (n<3) reason='Меньше трёх пар';
  else {
    const mx=pairs.reduce((s,[x])=>s+x,0)/n, my=pairs.reduce((s,[,y])=>s+y,0)/n;
    let xx=0,yy=0,xy=0;
    for(const [x,y] of pairs){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my)}
    if(xx>0&&yy>0) r=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));
    else reason='Постоянный ряд';
  }
  return {a:a.label,b:b.label,n,r,reason};
}

const spendingComponents = [
  ['Потребление домашних хозяйств и НКООДХ','NE.CON.PRVT.KN'],
  ['Государственное потребление','NE.CON.GOVT.KN'],
  ['Валовое накопление капитала','NE.GDI.TOTL.KN'],
  ['Экспорт товаров и услуг','NE.EXP.GNFS.KN'],
  ['Импорт товаров и услуг (со знаком минус)','NE.IMP.GNFS.KN']
];

function officialContext(input) {
  const catalogue=Q.countryEvidence;
  const records=catalogue.episodes[input.iso]||[];
  const byMetric=records.filter(e=>e.keys.some(k=>input.keys.includes(k)));
  const episodes=byMetric.filter(e=>input.from<=e.from&&e.to<=input.to).map(e=>{
    const matched=e.keys.filter(k=>input.keys.includes(k));
    // A report may cover an economy even when this version of WDI has a gap.
    const values=matched.map(k=>{
      for(let y=e.to;y>=e.from;y--){
        const row=ob(input.iso,y);
        const v=row[k];
        if(finite(v))return metValueLabel(k,v,y,k==='tariff_wm_ip'&&row.tariff_imputed===1);
      }
      return reportMetrics[k].label+' · в панели за эпизод пропуск';
    });
    return {...e, matched, values, citation:catalogue.sources[e.source]};
  });
  const missing=input.keys.filter(k=>!episodes.some(e=>e.matched.includes(k)));
  const available=[...new Set(byMetric.map(e=>reportPeriod({from:e.from,to:e.to})))];
  let accounts=null;
  if(input.keys.includes('gdp_growth')){
    const observations=catalogue.accounts[input.iso]||{};
    const candidates=years(input.from,input.to).filter(y=>observations[y]&&finite(ob(input.iso,y).gdp_growth));
    // Use a year covered by the cited GDP material when possible, then largest absolute annual growth.
    const documented=candidates.filter(y=>episodes.some(e=>e.matched.includes('gdp_growth')&&e.from<=y&&y<=e.to));
    const pool=documented.length?documented:candidates;
    if(pool.length){
      const year=pool.reduce((a,b)=>Math.abs(ob(input.iso,a).gdp_growth)>=Math.abs(ob(input.iso,b).gdp_growth)?a:b);
      const values=observations[year],growth=ob(input.iso,year).gdp_growth;
      accounts={year,values,growth,residual:growth-values.reduce((a,b)=>a+b,0)};
    }
  }
  return {episodes,missing,available,accounts};
}
function metValueLabel(k,value,year,imputed){
  const m=reportMetrics[k];
  return m.label+' '+year+' · '+num(value,k==='gta_total'?0:2)+' '+m.unit+(imputed?' (интерполяция)':'');
}
function contextPreview(m) {
  const {episodes,missing,accounts,available}=m.context;
  if(!m.keys.length)return '';
  const count=episodes.length;
  const items=episodes.map(e=>'<article><b>'+reportPeriod(e)+' · '+esc(e.matched.map(k=>reportMetrics[k].label).join(', '))+'</b>'+
    '<p>'+esc(e.text)+'</p><a href="'+esc(e.citation.url)+'" target="_blank" rel="noopener">'+esc(e.citation.org)+' · '+esc(e.citation.title)+'</a></article>').join('');
  return '<div class="reportcontext"><h3>Что объясняет динамику</h3>'+
    (count?'<details><summary>Эпизоды в официальных источниках · '+count+'</summary>'+items+'</details>':
    '<p>В подборке нет публикации, объясняющей выбранные показатели за этот период.'+(available.length?' Доступные периоды по этим показателям: '+esc(available.join(', '))+'.':'')+'</p>')+
    (count&&missing.length?'<small>Без отдельного объяснения за период: '+esc(missing.map(k=>reportMetrics[k].label).join(', '))+'.</small>':'')+
    (accounts?'<small>В PDF также включён вклад компонентов расходов в рост ВВП за '+accounts.year+' год.</small>':'')+'</div>';
}
function pdfContext(m) {
  const {episodes,missing,accounts,available}=m.context;
  const heading={text:'Что объясняет динамику',style:'heading'};
  const panelNote={text:'Числа в строке «В панели» приведены по базе исследования. Ранние публикации могут содержать оценки до пересмотра статистики.',style:'note'};
  const blocks=[];
  for(const e of episodes){
    const labels=e.matched.map(k=>reportMetrics[k].label).join(', ');
    const title=reportPeriod(e)+' · '+labels+(e.kind==='policy'?' · торговое решение':'');
    blocks.push({unbreakable:true,stack:[...(blocks.length?[]:[heading,panelNote]),
      {text:title,style:'subhead'},{text:e.text,margin:[0,1,0,3]},
      {text:'В панели: '+e.values.join('   /   '),style:'note'},
      {text:e.citation.org+' · '+e.citation.title,link:e.citation.url,style:'source',decoration:'underline'}]});
  }
  if(!episodes.length)blocks.push({unbreakable:true,stack:[heading,{text:'Для выбранных показателей и периода в подборке нет странового объяснения из официальной публикации.'+
    (available.length?' Для этих показателей есть материалы за другие годы: '+available.join(', ')+'.':''),style:'note'}]});
  if(episodes.length && missing.length)blocks.push({text:'Отдельное объяснение в выбранные годы отсутствует в подборке для показателей: '+missing.map(k=>reportMetrics[k].label).join(', ')+'.',style:'note'});
  if(episodes.some(e=>e.kind==='policy'))blocks.push({text:'Торговое решение относится к указанным товарам и партнёрам. Его вклад в средневзвешенный тариф или общее число мер требует отдельного расчёта.',style:'note'});
  if(accounts){
    const {year,values,growth,residual}=accounts;
    const source=(code,label)=>({text:label,link:'https://data.worldbank.org/indicator/'+code+'?locations='+(D.codes[m.iso]||m.iso),color:'#126d62',decoration:'underline'});
    blocks.push({unbreakable:true,stack:[{text:'Из чего сложился рост ВВП в '+year+' году',style:'subhead'},
      {text:'Реальный ВВП изменился на '+signed(growth,2)+'%. Таблица показывает вклад каждого вида расходов в это изменение по национальным счетам в постоянных ценах.',margin:[0,1,0,4]},
      pdfTable(['Компонент расходов','Вклад, п.п.'],[...spendingComponents.map(([label],i)=>[label,signed(values[i],2)]),['Расхождение с ростом ВВП',signed(residual,2)]],['*',70]),
      {text:'Вклад равен годовому изменению компонента, делённому на ВВП предыдущего года, в процентах. Для импорта знак обратный. Сумма может отличаться из-за особенностей агрегирования и округления.',style:'note'},
      {text:['World Bank WDI · ',source('NY.GDP.MKTP.KN','ВВП'),...spendingComponents.flatMap(([label,code])=>['  /  ',source(code,label)])],style:'note'}]});
  }
  return blocks;
}

function makeReport(input) {
  const yrs=years(input.from,input.to), obs=yrs.map(y=>ob(input.iso,y));
  const series=input.keys.map(k=>reportSeries(k,obs));
  const correlations=[];
  for(const a of series.filter(s=>reportPolicy.includes(s.key)))
    for(const b of series.filter(s=>!reportPolicy.includes(s.key))) correlations.push(reportCorrelation(a,b));
  const models=series.filter(s=>reportOutcomes[s.key]).map(s=>Q[input.spec].find(
    r=>r.h===input.horizon && r.outcome===reportOutcomes[s.key]));
  const scenarioModels=input.scenario?series.filter(s=>reportOutcomes[s.key]).map(s=>Q.lp.find(
    r=>r.h===input.scenario.h && r.outcome===reportOutcomes[s.key])):[];
  return {...input,name:country(input.iso),yrs,series,correlations,models,scenarioModels,context:officialContext(input)};
}

function reportMetricValue(s,v){return finite(v)?num(v,s.key==='gta_total'?0:2):'—'}
function reportDelta(s) {
  return finite(s.delta) ? signed(s.delta,s.key==='gta_total'?0:2)+' '+(s.unit==='%'?'п.п.':s.unit) : '—';
}
function reportPeriod(m){return m.from===m.to?String(m.from):m.from+'–'+m.to}
function reportYears(list) {
  const groups=[];
  for(const y of list){let last=groups.at(-1);if(last&&last[1]===y-1)last[1]=y;else groups.push([y,y])}
  return groups.map(([a,b])=>a===b?String(a):a+'–'+b).join(', ');
}
function reportNotes(s,m) {
  if(!s.n)return 'За выбранный период в панели нет значений.';
  const notes=[];
  if(m.from!==m.to && finite(s.delta)){
    const unit=s.unit==='%'?'п.п.':s.unit;
    notes.push('Изменение между '+m.from+' и '+m.to+' гг. составило '+signed(s.delta,s.key==='gta_total'?0:2)+' '+unit);
  }
  if(s.missing.length)notes.push('Пропуски: '+reportYears(s.missing)+'.');
  if(s.imputed.length)notes.push('Интерполированный тариф: '+reportYears(s.imputed)+'.');
  return notes.join(' ') || 'Данные доступны за весь выбранный период.';
}

function reportMarkup() {
  const input=reportInputs(), m=makeReport(input), current=JSON.stringify(input);
  const previous=generatedReport?.signature===current ? generatedReport : null;
  const checkboxes=Object.entries(reportMetrics).map(([k,metric])=>
    '<label><input type="checkbox" data-report-key="'+k+'" '+(reportSelection.has(k)?'checked':'')+'> '+esc(metric.long)+'</label>').join('');
  const summary=m.series.map(s=>'<tr><td>'+esc(s.long)+'</td><td>'+reportMetricValue(s,s.first)+'</td>'+
    (m.from!==m.to?'<td>'+reportMetricValue(s,s.last)+'</td>':'')+'<td>'+s.n+' / '+m.yrs.length+'</td></tr>').join('');
  const info=m.series.length?'Страновые ряды и графики'+(m.correlations.length?' · корреляции':'')+
    (m.models.length?' · панельные оценки':'')+(m.scenarioModels.length?' · сценарий':''):'Выберите хотя бы один показатель.';
  return '<div class="reportlayout">'+panel('Параметры отчёта','', '<div class="pad reportform">'+
    '<label>Страна '+countrySel('iso',S.iso)+'</label><div class="reportdates"><label>С '+yearSel('start',S.start)+'</label><label>По '+yearSel('end',S.end)+'</label></div>'+
    '<fieldset><legend>Показатели</legend>'+checkboxes+'</fieldset>'+
    (m.models.length?'<label>Панельная модель '+specSelect()+'</label><label>Горизонт отклика '+select('h',years(0,5).map(h=>[h,'h = '+h]),S.h,'Горизонт модели')+'</label>':'')+
    (m.scenario?'<p class="note">Включён сценарий из симулятора за '+m.scenario.year+' год · '+signed(m.scenario.shock)+' п.п. · h = '+m.scenario.h+' '+button('Исключить','omitReportScenario','','textbtn')+'</p>':'')+
    '<button class="btn accent" data-act="downloadReport" '+(!m.series.length||reportBusy?'disabled':'')+'>'+icon('download')+(reportBusy?'Формирование PDF…':'Скачать PDF')+'</button>'+
    '<div class="reportstatus" role="status">'+(previous?'<a href="'+esc(previous.url)+'" download="'+previous.filename+'">Скачать готовый файл повторно</a>':'')+'</div></div>')+
    panel('Предпросмотр','Данные для выбранного отчёта','<div class="reportsheet"><div class="reportbrand">Trade Atlas</div><h2>'+esc(m.name)+'</h2>'+
    '<p class="reportperiod">'+reportPeriod(m)+' · '+esc(m.iso)+'</p><p>'+esc(info)+'</p>'+
    (m.series.length?'<div class="tablewrap"><table><thead><tr><th>Показатель</th><th>'+m.from+'</th>'+(m.from!==m.to?'<th>'+m.to+'</th>':'')+'<th>Лет с данными</th></tr></thead><tbody>'+summary+'</tbody></table></div>'+
    '<small>Значения в процентах, меры GTA — в штуках. Тире обозначает пропуск.</small>':'')+
    contextPreview(m)+
    (m.models.length?'<p class="reportfoot">Коэффициенты в PDF оценены по панели стран. Период выше относится к показателям выбранной страны.</p>':'')+'</div>')+'</div>';
}

function reportChart(s,m){
  const W=495,H=122,L=64,R=W-12,T=9,B=H-22,known=s.values.filter(finite);
  if(!known.length)return null;
  let lo=Math.min(...known),hi=Math.max(...known);
  const pad=hi===lo?Math.max(.5,Math.abs(hi)*.05):(hi-lo)*.12;hi+=pad;lo-=pad;
  const x=i=>m.yrs.length===1?(L+R)/2:L+i*(R-L)/(m.yrs.length-1);
  const y=v=>T+(hi-v)*(B-T)/(hi-lo);
  const txt=(xp,yp,str,anchor)=>'<text x="'+xp+'" y="'+yp+'" text-anchor="'+anchor+'" fill="#465a68" font-size="9" font-family="Inter">'+esc(str)+'</text>';
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'">';
  for(let i=0;i<3;i++){let v=lo+i*(hi-lo)/2;svg+='<path d="M'+L+' '+y(v)+'H'+R+'" stroke="#d7e2e4"/>'+txt(L-7,y(v)+3,num(v,hi-lo>10?0:2),'end')}
  let path='',move=true;
  s.values.forEach((v,i)=>{if(!finite(v)){move=true;return}path+=(move?'M':'L')+x(i).toFixed(2)+' '+y(v).toFixed(2)+' ';move=false});
  svg+='<path d="'+path+'" stroke="#14786c" stroke-width="1.8" fill="none"/>';
  s.values.forEach((v,i)=>{if(!finite(v))return;
    if(s.imputed.includes(m.yrs[i]))svg+='<rect x="'+(x(i)-2.3)+'" y="'+(y(v)-2.3)+'" width="4.6" height="4.6" fill="#b46b22"/>';
    else svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="2" fill="#14786c"/>';
  });
  const tickCount=Math.min(5,m.yrs.length);
  for(let t=0;t<tickCount;t++){let i=tickCount===1?0:Math.round(t*(m.yrs.length-1)/(tickCount-1));svg+=txt(x(i),H-4,m.yrs[i],'middle')}
  return {svg:svg+'</svg>',width:495};
}

function pdfTable(header,rows,widths){
  return {margin:[0,5,0,9],fontSize:8.7,table:{headerRows:1,dontBreakRows:true,widths,
    body:[header.map(text=>({text,bold:true,color:'#ffffff',fillColor:'#254c53'})),...rows.map((row,i)=>row.map(text=>({text:String(text),fillColor:i%2?'#ffffff':'#f0f5f4'})))]},
    layout:{hLineWidth:()=>0,vLineWidth:()=>0,paddingLeft:()=>5,paddingRight:()=>5,paddingTop:()=>5,paddingBottom:()=>5}};
}

function modelFinding(r) {
  const interval=r.low<=0&&r.high>=0?'Интервал включает ноль.':'Интервал целиком '+(r.low>0?'выше':'ниже')+' нуля.';
  return outs[r.outcome][0]+' · '+signed(r.beta,3)+' '+outs[r.outcome][1]+(outs[r.outcome][1].endsWith('.')?' ':'. ')+interval;
}
function pdfReportDefinition(m){
  const text=(s)=>({text:s,margin:[0,2,0,6]});
  const heading=(s)=>({text:s,style:'heading'});
  const content=[{text:'Торговая политика и макроэкономика',fontSize:12,color:'#197568'},
    {text:m.name,fontSize:32,bold:true,margin:[0,2,0,1]},{text:reportPeriod(m)+'   /   '+m.iso,style:'kicker'},
    heading('Основные показатели'),text(m.from===m.to?'Годовые наблюдения выбранной страны.':'Годовые наблюдения выбранной страны. Изменение рассчитано по значениям на границах периода до округления.'),
    pdfTable(m.from===m.to?['Показатель','Ед.',String(m.from),'Лет с данными']:['Показатель','Ед.',String(m.from),String(m.to),'Изменение','Лет с данными'],
      m.series.map(s=>[s.long,s.unit,reportMetricValue(s,s.first),...(m.from===m.to?[]:[reportMetricValue(s,s.last),reportDelta(s)]),s.n+' / '+m.yrs.length]),
      m.from===m.to?['*',27,56,64]:['*',22,45,45,65,56]),
    {text:'Тире обозначает пропуск. Для рядов в процентах изменение выражено в процентных пунктах.',style:'note'},
    heading('Динамика за период')];
  for(const s of m.series){const chart=reportChart(s,m);content.push({unbreakable:true,stack:[
    {text:s.long+' · '+s.unit,style:'subhead'},...(chart?[chart]:[]),
    {text:reportNotes(s,m)+(s.imputed.length?' Квадраты отмечают восстановленные значения.':''),style:'note'}]})}
  content.push(...pdfContext(m));
  if(m.correlations.length){
    content.push({unbreakable:true,stack:[heading('Связь показателей внутри страны'),
      text('Корреляция Пирсона рассчитана по совпадающим годам каждого ряда за '+m.from+'–'+m.to+'. Для расчёта нужны три пары и вариация обоих показателей.'),
      pdfTable(['Показатель политики','Макропоказатель','r','Число пар'],
        m.correlations.map(c=>[c.a,c.b,finite(c.r)?num(c.r,3):c.reason,c.n]),['*','*',86,38])]});
    const valid=m.correlations.filter(c=>finite(c.r));
    if(valid.length){const c=valid.reduce((a,b)=>Math.abs(a.r)>=Math.abs(b.r)?a:b);
      content.push(text('Для пары «'+c.a+' / '+c.b+'» наблюдаемая линейная связь '+(c.r>0?'положительная':c.r<0?'отрицательная':'нулевая')+' (r = '+num(c.r,3)+', '+c.n+' пар). Корреляция описывает совместное движение рядов.'))}
  }
  if(m.models.length){const gta=m.spec==='gtaLp';
    content.push({unbreakable:true,stack:[heading('Результаты панельной модели'),
      text(specs[m.spec]+'. Годы шока '+(gta?'2009–2021':'2000–2022')+'. Горизонт h = '+m.horizon+'. Оценки по всей выборке стран при прочих равных.'),
      text('Накопленный отклик от t−1 до t+h на '+(gta?'увеличение ln(1 + число мер GTA) на одно стандартное отклонение.':'повышение средневзвешенного тарифа на 1 п.п.')+' Интервал доверия 90%, стандартные ошибки кластеризованы по странам.'),
      pdfTable(['Исход','Оценка','90% ДИ','N','Стран'],m.models.map(r=>[
        outs[r.outcome][0]+', '+outs[r.outcome][1],signed(r.beta,3),num(r.low,3)+' … '+num(r.high,3),num(r.n,0),r.countries]),['*',48,114,42,37]),
      ...m.models.map(r=>({text:modelFinding(r),fontSize:9,margin:[0,1,0,3]}))]});
    if(m.keys.includes('inflation'))content.push({text:'В страновом разделе инфляция измеряет годовой рост ИПЦ. Исход модели цен — накопленное изменение уровня цен по винсоризованной инфляции.',style:'note'});
    if(m.spec==='sensitivity')content.push({text:'В этой спецификации линейно восстанавливаются только внутренние разрывы длиной до трёх лет. Страновые ряды в первом разделе соответствуют переданной панели.',style:'note'});
  }
  if(m.scenarioModels.length){const sc=m.scenario;
    content.push({unbreakable:true,stack:[heading('Сценарий изменения тарифа'),text('Базовый год '+sc.year+'. Изменение тарифа '+signed(sc.shock)+' п.п., горизонт h = '+sc.h+'. Оценка равна общему панельному коэффициенту, умноженному на выбранное изменение.'),
      pdfTable(['Исход','Расчётное изменение','90% ДИ'],m.scenarioModels.map(r=>{
        const bounds=[r.low*sc.shock,r.high*sc.shock].sort((a,b)=>a-b);return [outs[r.outcome][0],signed(r.beta*sc.shock,3)+' '+outs[r.outcome][1],num(bounds[0],3)+' … '+num(bounds[1],3)]}),['*',110,112])]});
  }
  const sources=[];
  for(const s of m.series){
    const code=reportWdi[s.key];
    if(code)sources.push({text:s.long+' · WDI '+code,link:'https://data.worldbank.org/indicator/'+code,style:'source'});
    if(s.key==='gta_total')sources.push({text:'Global Trade Alert · новые меры Red и Amber, включая тарифные. Год введения, при отсутствии даты — год объявления.',link:'https://globaltradealert.org/',style:'source'});
    if(s.key==='tfp_growth')sources.push({text:'Penn World Table 11.0 · рост TFP = 100 × изменение ln(rtfpna).',link:'https://www.rug.nl/ggdc/productivity/pwt/',style:'source'});
  }
  content.push({unbreakable:true,stack:[heading('Источники и методика'),
    {text:'В панели исследования '+num(countries.length,0)+' стран и территорий, 1995–2024. WDI — выгрузка от 11.11.2026. Таблицы и графики используют доступные наблюдения.',style:'note'},...sources,
    ...(m.keys.includes('tariff_wm_ip')?[{text:'Тариф — обработанный ряд из исходной панели. В отдельных длинных разрывах восстановлены первые три года.',style:'note'}]:[]),
    ...(m.models.length?[{text:'Метод локальных проекций. В модели учтены эффекты стран и лет, два лага шока и исхода. Интерпретация связей зависит от допущений об экзогенности шока.',style:'note'}]:[])]});
  return {pageSize:'A4',pageMargins:[48,53,48,48],info:{title:'Trade Atlas · '+m.name+' · '+reportPeriod(m),author:'Trade Atlas'},
    defaultStyle:{font:'Inter',fontSize:10,lineHeight:1.15,color:'#1b3341'},styles:{
      heading:{fontSize:16,bold:true,color:'#163e43',margin:[0,13,0,5]},
      subhead:{fontSize:12,bold:true,margin:[0,9,0,4]},kicker:{fontSize:12,color:'#536d77',margin:[0,2,0,7]},
      note:{color:'#4c626b',fontSize:9,margin:[0,4,0,5]},source:{color:'#126d62',fontSize:9,margin:[0,2,0,3]}},
    header:()=>({margin:[48,21,48,0],columns:[{text:'TRADE ATLAS',bold:true,color:'#14766b',fontSize:10},{text:'Аналитический отчёт',alignment:'right',fontSize:9,color:'#536d77'}]}),
    footer:(n,total)=>({margin:[48,12,48,0],columns:[{text:m.name+' · '+reportPeriod(m),color:'#536d77',fontSize:9},{text:n+' / '+total,alignment:'right',fontSize:9,color:'#536d77'}]}),
    content};
}

function loadPdfEngine(){
  if(reportLibraryPromise)return reportLibraryPromise;
  const loadScript=new Promise((resolve,reject)=>{
    if(window.pdfMake){resolve();return}
    const script=document.createElement('script');
    script.src='pdfmake-0.2.20.min.js';
    script.onload=resolve;
    script.onerror=()=>{script.remove();reject(new Error('Не удалось загрузить библиотеку PDF. Повторите попытку.'))};
    document.head.append(script);
  });
  async function font(weight){
    const filename='inter-'+weight+'.ttf', response=await fetch('fonts/'+filename);
    if(!response.ok)throw new Error('Не удалось загрузить шрифт отчёта.');
    const data=new Uint8Array(await response.arrayBuffer());
    let binary='';
    for(let i=0;i<data.length;i+=8192) binary+=String.fromCharCode(...data.subarray(i,i+8192));
    return [filename,btoa(binary)];
  }
  reportLibraryPromise=Promise.all([loadScript,font(400),font(700)]).then(([,regular,bold])=>({
    engine:window.pdfMake, vfs:Object.fromEntries([regular,bold]),
    fonts:{Inter:{normal:regular[0],bold:bold[0],italics:regular[0],bolditalics:bold[0]}}
  })).catch(e=>{reportLibraryPromise=null;throw e});
  return reportLibraryPromise;
}

async function generateCountryReport(){
  if(reportBusy || !reportSelection.size)return;
  const input=reportInputs(), signature=JSON.stringify(input), model=makeReport(input);
  const filename='Trade-Atlas_'+input.iso+'_'+input.from+'-'+input.to+'.pdf';
  reportBusy=true;
  render();
  try{
    const {engine,fonts,vfs}=await loadPdfEngine();
    const pdf=engine.createPdf(pdfReportDefinition(model),null,fonts,vfs);
    const blob=await new Promise((resolve,reject)=>{
      const doc=pdf.getStream();
      const chunks=[];
      doc.on('data',chunk=>chunks.push(chunk));
      doc.on('error',reject);
      doc.on('end',()=>resolve(new Blob(chunks,{type:'application/pdf'})));
      doc.end();
    });
    if(generatedReport)URL.revokeObjectURL(generatedReport.url);
    generatedReport={signature,url:URL.createObjectURL(blob),filename};
    const link=document.createElement('a');
    link.href=generatedReport.url;link.download=filename;
    document.body.append(link);link.click();link.remove();
  }finally{reportBusy=false;if(S.page==='report')render()}
}

document.addEventListener('change',e=>{
  const key=e.target.dataset.reportKey;
  if(!Object.hasOwn(reportMetrics,key))return;
  if(e.target.checked)reportSelection.add(key);else reportSelection.delete(key);
  render();
  document.querySelector('[data-report-key="'+key+'"]')?.focus();
});
