'use strict';
const pages=[
 ['overview','Обзор мира','globe','Мировая торговля','Торговые ограничения и макроэкономика стран мира.'],
 ['macro','Макропоказатели','layout-dashboard','Макроэкономическая панель','Динамика показателей и их связь с торговой политикой.'],
 ['compare','Сравнение стран','git-compare-arrows','Сравнение стран','Торговая политика и макроэкономика на общей шкале времени.'],
 ['lab','Эконометрика','flask-conical','Эконометрическая лаборатория','Панельные оценки, локальные проекции и проверки устойчивости.'],
 ['sim','Симулятор политики','sliders-horizontal','Симулятор торговой политики','Отклик показателей на изменение средневзвешенного тарифа.'],
 ['method','Методология','book-open','Методология исследования','Выборка, источники, спецификация и ограничения анализа.'],
 ['data','Таблица данных','database','Данные исследования','Наблюдения панели, исходные значения и экспорт выборки.'],
 ['report','Аналитический отчёт','file-text','Аналитический отчёт','Выберите страну, период и показатели для PDF.']
];
const met={
 tariff_wm_ip:{label:'Средний тариф',long:'Средневзвешенный тариф',unit:'%',color:'#34deee',ico:'layers',cuts:[2,5,10,20]},
 gdp_growth:{label:'Рост ВВП',long:'Рост реального ВВП',unit:'%',color:'#74a7ff',ico:'chart-no-axes-combined',cuts:[0,2,5,8]},
 inflation:{label:'Инфляция',long:'Инфляция по ИПЦ',unit:'%',color:'#ffb47c',ico:'activity',cuts:[0,2,5,10]},
 unemp:{label:'Безработица',long:'Уровень безработицы',unit:'%',color:'#aea4ff',ico:'users',cuts:[3,6,10,15]},
 gta_total:{label:'Меры GTA',long:'Новые меры GTA',unit:'шт.',color:'#78d5ea',ico:'landmark',cuts:[1,5,20,100]},
 emp_pop:{label:'Занятость',long:'Занятые среди населения 15+',unit:'%',color:'#abc0fa',ico:'users',cuts:[45,55,65,75]}
};
const keys=Object.keys(met),primary=keys.slice(0,4),palette=['#214a91','#2367b5','#158cc5','#16b7db','#67f2fa'],lineColors=['#43deef','#7ba6ff','#ffb47c'];
const S={page:'overview',iso:'DEU',year:2021,start:2009,end:2021,metric:keys[0],macro:'gdp_growth',comp:['DEU','USA'],zoom:1,expanded:false,change:false,macrotab:'trend',compareChange:false,outcome:'gdp',spec:'lp',h:3,reg:'s',labtable:'',shock:1,simh:3,simout:'gdp',methodTab:'sample',coverageKey:'tariff_wm',dataQuery:'',dFrom:1995,dTo:2024,dPage:0,dSort:'iso3',dDesc:false,dSample:null,dCols:['tariff_wm','tariff_wm_ip','gta_total','gdp_growth','inflation','unemp','emp_pop']};
let D,W,Q,rows=[],byKey=new Map(),indexByKey=new Map(),countries=[],byIso=new Map(),cachedMeans=new Map(),worldFeatures,mobileOpen=false;
const regionNames=new Intl.DisplayNames(['ru'],{type:'region'});const years=(a=1995,b=2024)=>Array.from({length:Math.max(0,b-a+1)},(_,i)=>a+i);
const ob=(i=S.iso,y=S.year)=>byKey.get(i+'-'+y)||{},country=i=>byIso.get(i)?.name||i,flag=i=>{const code=D.codes[i];return code?Array.from(code).map(c=>String.fromCodePoint(c.charCodeAt(0)+127397)).join(''):''};
const $=s=>document.querySelector(s),opt=(v,t,sel)=>'<option value="'+esc(v)+'" '+(String(v)===String(sel)?'selected':'')+'>'+esc(t)+'</option>';
function select(bind,opts,value,title){return '<select data-bind="'+bind+'" aria-label="'+esc(title||bind)+'">'+opts.map(([v,t])=>opt(v,t,value)).join('')+'</select>'}
const yearSel=(b,v,a=1995,z=2024)=>select(b,years(a,z).map(y=>[y,y]),v,'Год');const metricSel=(b,v,ls=keys)=>select(b,ls.map(k=>[k,met[k].label]),v,'Показатель');
const countrySel=(bind,v,exclude=[])=>select(bind,countries.filter(c=>!exclude.includes(c.iso)).map(c=>[c.iso,c.name]),v,'Страна');
const button=(txt,act,ic,cls='btn')=>'<button class="'+cls+'" data-act="'+act+'">'+(ic?icon(ic):'')+txt+'</button>';
const actionIcon=(a,n,t)=>'<button class="iconbtn" data-act="'+a+'" aria-label="'+esc(t)+'" title="'+esc(t)+'">'+icon(n)+'</button>';
const value=(v,k)=>finite(v)?num(v,k==='gta_total'?0:2)+' '+met[k].unit:'Нет данных';
function mean(y,k){const id=y+k;if(!cachedMeans.has(id)){const a=countries.map(c=>ob(c.iso,y)[k]).filter(finite);cachedMeans.set(id,{v:a.length?a.reduce((a,b)=>a+b)/a.length:null,n:a.length})}return cachedMeans.get(id)}
function nav(page){stopMapPlayback();finishSort(false);dashboardEditing=false;const oldPage=S.page;if(page==='report'&&S.page!=='report')enterReport();if(page==='compare'&&S.comp.length===1)S.comp.push(S.comp[0]==='USA'?'DEU':'USA');if(!pages.some(p=>p[0]===page))page='overview';S.page=page;S.expanded=false;document.body.classList.remove('navopen');if(location.hash!=='#'+page)history.pushState(null,'','#'+page);if(page==='sim'&&finite(ob().tariff_wm_ip))S.shock=Math.max(-ob().tariff_wm_ip,S.shock);
 render();
 if(oldPage!==page&&page!=='report'&&motionOK())$('#main .hero')?.animate?.([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
 window.scrollTo({top:0,behavior:'instant'})}
function brand(){return '<a class="wordmark" href="#overview"><img src="mark.svg?v=terminal8" alt=""><span><b class="brandname">Trade Atlas</b><span class="branddesc">RESEARCH TERMINAL</span></span></a>'}
function rail(){let html=brand()+button('Найти страну <kbd>/</kbd>','search','search','railsearch');
 for(const [title,ps] of [['Обзор',pages.slice(0,3)],['Анализ',pages.slice(3,5)],['Исследование',pages.slice(5)]]){
 html+='<div class="navsect">'+title+'</div>'+ps.map(([k,t,i])=>'<button class="navitem '+(k===S.page?'active':'')+'" data-nav="'+k+'" '+(k===S.page?'aria-current="page"':'')+'>'+icon(i)+t+'</button>').join('')}
 $('#rail').innerHTML=html+'<div class="railfoot"><div><span class="caps">Источники данных</span><p>World Bank · PWT · GTA</p><small>Панель 1995–2024</small></div></div>';
}
function topbar(){const pg=pages.find(p=>p[0]===S.page);$('#top').innerHTML='<div class="mast-brand">'+brand()+'</div><div class="crumb"><button class="iconbtn menu" data-act="menu" aria-label="Навигация">'+icon('menu')+'</button><span class="trail">Рабочее пространство</span><span class="trail">'+icon('chevron-right')+'</span><b>'+pg[1]+'</b></div><div class="topactions">'+button('Найти страну <kbd>/</kbd>','search','search','pill top-search')+(S.page==='report'?'':'<button class="pill reportshortcut" data-nav="report">'+icon('file-text')+' Отчёт</button>')+'<span class="dataset"><i class="dot"></i> Панель 1995–2024</span>'+actionIcon('fullscreen','maximize','Полноэкранный режим')+'</div>';document.title=pg[3]+' · Trade Atlas'}
function panel(title,subtitle,body,aside='',cls=''){return '<section class="panel '+cls+'"><div class="panelhead"><div><h2>'+title+'</h2>'+(subtitle?'<p>'+subtitle+'</p>':'')+'</div>'+aside+'</div>'+body+'</section>'}
function render(){if(!D)return;finishSort(false);chartId=0;rail();topbar();const pg=pages.find(p=>p[0]===S.page);document.body.dataset.page=S.page;const topDate=['overview','macro','compare','sim'].includes(S.page);
 $('#main').innerHTML='<div class="hero"><div><h1>'+pg[3]+'</h1><p>'+pg[4]+'</p></div><div class="hero-tools">'+layoutToggle()+(topDate?'<div class="datectl">'+icon('calendar-days')+yearSel('year',S.year)+'</div>':'')+'</div></div>'+({overview,macro,compare,lab,sim,method,dataPage,report:reportMarkup}[S.page==='data'?'dataPage':S.page])()+'<footer class="footer"><span>Trade Atlas · Исследование протекционизма</span><span>'+num(countries.length,0)+' экономик · '+num(rows.length,0)+' наблюдений</span></footer>';
}
function kpis(global=true){return '<div class="kpis">'+primary.map(k=>{const m=met[k],v=global?mean(S.year,k).v:ob()[k],ys=years(Math.max(1995,S.year-11),S.year),vs=ys.map(y=>global?mean(y,k).v:ob(S.iso,y)[k]);return '<button class="kpi" style="--c:'+m.color+'" data-metric="'+k+'" aria-pressed="'+(k===(global?S.metric:S.macro))+'" title="'+esc(global?'Невзвешенное среднее по экономикам с данными':'Динамика показателя страны')+'"><div class="metricname"><span class="metricicon">'+icon(m.ico)+'</span>'+m.label+'</div><div class="kpibody"><div class="big">'+num(v)+'<em>%</em></div>'+spark(vs,m.color)+'</div><div class="kpinote">'+(global?'Среднее · <b>'+mean(S.year,k).n+'</b> экономик':esc(country(S.iso))+' · '+S.year)+'</div></button>'}).join('')+'</div>'}
function mapValue(iso){const n=ob(iso,S.year)[S.metric];if(!S.change)return n;const b=ob(iso,S.start)[S.metric];return finite(n)&&finite(b)?n-b:null}
function mapScale(){const k=S.metric,m=met[k],delta=S.change,cuts=delta?(k==='gta_total'?[-10,-1,1,10]:[-5,-1,1,5]):m.cuts,colors=delta?['#f5a46f','#a57176','#40547a','#247faf','#4fd8eb']:palette;
 return {cuts,colors};
}
function countryPaint(iso, cuts, colors){
 const v=mapValue(iso), k=S.metric, m=met[k];
 return {fill:finite(v)?colors[cuts.filter(c=>v>=c).length]:'url(#nodata)',
   tip:country(iso)+' · '+(finite(v)?num(v,k==='gta_total'?0:2)+' '+(S.change&&k!=='gta_total'?'п.п.':m.unit):'нет данных')};
}
function mapSubtitle(){return met[S.metric].long+' · '+(S.change?'изменение с '+S.start+' по '+S.year:'уровень за '+S.year+' год')}
function mapPanel(){const k=S.metric,{cuts,colors}=mapScale();
 const selected=worldFeatures.get(S.iso);let vb=W.viewBox;if(S.zoom>1&&selected){let [, ,w,h]=W.viewBox.split(' ').map(Number);let zw=w/S.zoom,zh=h/S.zoom;vb=[Math.max(0,Math.min(w-zw,selected.cx-zw/2)),Math.max(0,Math.min(h-zh,selected.cy-zh/2)),zw,zh].join(' ')}
 let paths=W.features.map(f=>{
   const inn=byIso.has(f.iso),p=inn?countryPaint(f.iso,cuts,colors):{fill:'#1c2b49',tip:f.name+' · вне панели'};
   return '<path d="'+f.path+'" fill="'+p.fill+'" fill-rule="evenodd" stroke="#102449" stroke-width=".58" '+(inn?'data-iso="'+f.iso+'"':'')+' data-tip="'+esc(p.tip)+'"/>';
 }).join('');
 let oceans='<g aria-hidden="true" fill="#627f92" opacity=".62" font-family="Inter,sans-serif" font-size="8" letter-spacing="2.1" text-anchor="middle" pointer-events="none"><text x="146" y="278">ТИХИЙ ОКЕАН</text><text x="411" y="284">АТЛАНТИЧЕСКИЙ</text><text x="411" y="296">ОКЕАН</text><text x="694" y="336">ИНДИЙСКИЙ ОКЕАН</text></g>';
 let marker='';if(selected){let {cx,cy}=selected,lx=cx>760?-1:1,ln=country(S.iso),tw=Math.min(175,Math.max(50,ln.length*7+14));let labelX=cx+lx*16-(lx<0?tw:0);marker='<g pointer-events="none"><circle cx="'+cx+'" cy="'+cy+'" r="17" fill="url(#locator-glow)"/><path d="'+selected.path+'" fill="none" fill-rule="evenodd" stroke="#8bfaff" stroke-width="1"/><circle cx="'+cx+'" cy="'+cy+'" r="7" fill="#2ad9ff" fill-opacity=".26" stroke="#9cfaff"/><circle cx="'+cx+'" cy="'+cy+'" r="2.8" fill="#ffffff"/><rect x="'+labelX+'" y="'+(cy-12)+'" rx="3" width="'+tw+'" height="21" fill="#0a2450" stroke="#5296bc"/><text x="'+(labelX+tw/2)+'" y="'+(cy+2)+'" text-anchor="middle" fill="#d7feff" font-size="12">'+esc(ln)+'</text></g>'}
 const bounds=['< '+cuts[0],...cuts.slice(1).map((v,i)=>cuts[i]+'–'+v),'≥ '+cuts.at(-1)];
 return '<section class="panel mapbox '+(S.expanded?'screenmap':'')+'"><div class="panelhead"><div><h2>Карта мира</h2><p>'+esc(mapSubtitle())+'</p></div><div class="tools">'+metricSel('metric',k)+actionIcon('mapfull',S.expanded?'minimize':'maximize','Развернуть карту')+'</div></div><div class="mapstage"><svg viewBox="'+vb+'" role="img" aria-label="Интерактивная карта, выбор страны также доступен через поиск"><defs><radialGradient id="locator-glow"><stop stop-color="#57f2ff" stop-opacity=".85"/><stop offset="1" stop-color="#13ceff" stop-opacity="0"/></radialGradient><pattern id="land-screen" width="3.1" height="3.1" patternUnits="userSpaceOnUse"><rect width="3.1" height="3.1" fill="white"/><circle cx="1" cy="1" r=".72" fill="#627085"/></pattern><mask id="land-ink" maskUnits="userSpaceOnUse" x="0" y="0" width="1100" height="600"><rect width="1100" height="600" fill="url(#land-screen)"/></mask><pattern id="nodata" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#192a4a"/><path d="M0 4L4 0" stroke="#32486a" stroke-width="1"/></pattern></defs><path d="'+W.graticule+'" fill="none" stroke="#336398" stroke-width=".55" opacity=".66"/>'+oceans+'<path d="'+W.landOutline+'" fill="#1c2b49" fill-rule="evenodd" stroke="#102449" stroke-width=".58" pointer-events="none" aria-hidden="true"/><g mask="url(#land-ink)">'+paths+'</g>'+marker+'</svg><div class="mapbuttons">'+actionIcon('zoomIn','plus','Приблизить выбранную страну')+actionIcon('zoomOut','minus','Отдалить')+'</div></div><div class="maplegend">'+bounds.map((v,i)=>'<span><i class="swatch" style="background:'+colors[i]+'"></i>'+v+'</span>').join('')+'<span><i class="swatch" style="background:repeating-linear-gradient(135deg,#32486a 0 2px,#192a4a 2px 4px)"></i>Нет данных</span><span><i class="swatch" style="background:#1c2b49"></i>Вне панели</span></div><div class="timeline">'+playbackButton()+'<span>'+mapFirstYear()+'</span><input aria-label="Год карты" type="range" min="'+mapFirstYear()+'" max="2024" value="'+S.year+'" data-bind="year"><span>2024</span><strong>'+S.year+'</strong></div></section>'
}
function profile(){return '<section class="panel profile"><div class="panelhead"><h2>Профиль страны</h2>'+actionIcon('search','search','Выбрать страну')+'</div><div class="countryhead"><span class="flag" aria-hidden="true">'+flag(S.iso)+'</span><div><h3>'+esc(country(S.iso))+'</h3><span class="ticker">'+S.iso+' / '+S.year+'</span></div></div><dl class="profrows">'+[...primary,'gta_total'].map(k=>'<div class="profrow"><dt>'+met[k].label+'</dt><dd>'+value(ob()[k],k)+'</dd></div>').join('')+'</dl><div class="profiletrend"><div><span class="caps">Рост ВВП</span><small>'+Math.max(1995,S.year-7)+'–'+S.year+'</small></div>'+spark(years(Math.max(1995,S.year-7),S.year).map(y=>ob(S.iso,y).gdp_growth),'#7aaceb')+'</div><button class="footlink" data-nav="macro">Открыть показатели '+icon('chart-line')+'</button></section>'}
function periodControls(){return '<label>Период '+yearSel('start',S.start)+' – '+yearSel('end',S.end)+'</label>'}
function overviewChart(){
 const k=S.metric,us=years(S.start,S.end);
 return lineChart({years:us,active:S.year,series:[
   {label:country(S.iso),values:us.map(y=>ob(S.iso,y)[k]),color:lineColors[0]},
   {label:'Среднее по выборке',values:us.map(y=>mean(y,k).v),color:'#ffad72'}],
   unit:met[k].unit,label:'Динамика показателя',yearAction:true,height:132,width:420});
}
function measuresChart(){
 const span=years(S.start,S.end),values=span.map(year=>ob(S.iso,year).gta_total);
 const present=values.filter(finite);
 if(!present.length)return '<p class="empty">В выбранном периоде наблюдений GTA нет.</p>';
 const width=420,left=33,right=14,top=12,bottom=83,step=(width-left-right)/span.length;
 const max=Math.max(1,...present),bar=Math.min(19,step*.65);
 const grid=[0,max].map(n=>{
   const y=bottom-n/max*(bottom-top);
   return '<path d="M'+left+' '+y+'H'+(width-right)+'" stroke="#253c60"/><text x="'+(left-6)+'" y="'+(y+4)+'" text-anchor="end">'+num(n,0)+'</text>';
 }).join('');
 const bars=span.map((year,i)=>{
   const val=values[i],x=left+(i+.5)*step,h=finite(val)?(bottom-top)*val/max:0;
   const tip=year+' · '+(finite(val)?num(val,0)+' мер GTA':'нет данных');
   const mark=finite(val)?'<rect x="'+(x-bar/2)+'" y="'+(bottom-Math.max(1,h))+'" width="'+bar+'" height="'+Math.max(1,h)+'" fill="'+(year===S.year?'#85fcff':'url(#measures-fill)')+'"/>':'<circle cx="'+x+'" cy="'+bottom+'" r="1.8" fill="#6c7f9e"/>';
   const label=(i===0||i===span.length-1||(span.length>6&&i===Math.floor(span.length/2)))?'<text x="'+x+'" y="101" text-anchor="middle">'+year+'</text>':'';
   return mark+label+'<rect x="'+(x-step/2)+'" y="0" width="'+step+'" height="'+bottom+'" fill="transparent" data-pickyear="'+year+'" data-tip="'+esc(tip)+'"/>';
 }).join('');
 return '<svg class="chart measures-chart" viewBox="0 0 420 106" role="img" aria-label="Число новых ограничительных мер GTA по годам"><defs><linearGradient id="measures-fill" x2="0%" y2="100%"><stop stop-color="#4be9f5"/><stop offset="1" stop-color="#3166c8"/></linearGradient></defs>'+grid+bars+'</svg>';
}
function coverageBody(){
 return '<div class="coverage-rings">'+primary.map(k=>{
   const available=mean(S.year,k).n,pct=100*available/countries.length;
   const title=met[k].label+' · '+available+' из '+countries.length+' экономик';
   return '<div class="coverage-ring" role="img" aria-label="'+esc(title)+' · '+num(pct,0)+'%" data-tip="'+esc(title)+'"><svg viewBox="0 0 80 80" aria-hidden="true"><circle class="ring-track" cx="40" cy="40" r="31"/><circle cx="40" cy="40" r="31" pathLength="100" stroke="'+met[k].color+'" stroke-dasharray="'+pct+' 100" transform="rotate(-90 40 40)"/><text x="40" y="45" text-anchor="middle">'+num(pct,0)+'%</text></svg><span>'+met[k].label+'</span></div>';
 }).join('')+'</div>';
}
function overview(){
 const k=S.metric;
 const trend=panel('Динамика показателя',met[k].label+' · '+met[k].unit,'<div class="chartbox">'+overviewChart()+'</div>',button(S.start+' – '+S.end,'overviewOpts','settings-2','pill'));
 const episodes=panel('Торговые эпизоды','Кейсы исследования',Q.cases.map((c,i)=>'<button data-case="'+i+'" class="caseRow"><span class="caseIcon">'+icon(i===0?'git-compare-arrows':i===1?'landmark':'layers')+'</span><span><small>'+esc(c.period)+'</small><b>'+esc(c.title)+'</b></span>'+icon('chevron-right')+'</button>').join(''));
 const measures=panel('Новые торговые ограничения',esc(country(S.iso))+' · меры GTA, шт.','<div class="chartbox measures-body">'+measuresChart()+'</div>','<span class="window-period">'+S.start+'–'+S.end+'</span>');
 const coverage=panel('Покрытие данных','Доля экономик с наблюдением в выбранном году','<div class="coverage-body">'+coverageBody()+'</div>');
 return dashboardLayout([
   {id:'indicators',title:'Мировые показатели',icon:'activity',html:kpis()},
   {id:'map',title:'Карта мира',icon:'globe',weight:2,html:mapPanel()},
   {id:'trend',title:'Динамика показателя',icon:'chart-line',weight:1.55,html:trend},
   {id:'measures',title:'Новые торговые ограничения',icon:'landmark',weight:1,html:measures},
   {id:'country',title:'Профиль страны',icon:'map-pin',weight:1,html:profile()},
   {id:'coverage',title:'Покрытие данных',icon:'database',weight:1,html:coverage},
   {id:'cases',title:'Торговые эпизоды',icon:'layers',weight:1,html:episodes}
 ])+(dashboardEditing?'':'<div class="footcontrols">'+button(S.change?'Карта · изменение с '+S.start:'Карта · уровень за год','overviewOpts','settings-2','pill')+'</div>');
}
function showOverviewYear(year){
 S.year=Math.max(mapFirstYear(),Math.min(2024,year));
 const map=$('.mapbox');
 if(!map){render();return}
 const {cuts,colors}=mapScale();
 for(const path of map.querySelectorAll('[data-iso]')){
   const paint=countryPaint(path.dataset.iso,cuts,colors);
   path.setAttribute('fill',paint.fill);
   path.dataset.tip=paint.tip;
 }
 $('#tip').hidden=true;
 map.querySelector('.panelhead p').textContent=mapSubtitle();
 const timeline=map.querySelector('.timeline');
 timeline.querySelector('input').value=S.year;
 timeline.querySelector('strong').textContent=S.year;
 paintPlayButton(timeline.querySelector('[data-map-play]'));
 const yearSelect=$('.hero [data-bind="year"]');
 yearSelect.selectedIndex=S.year-1995;
 const temp=document.createElement('div');
 temp.innerHTML=kpis()+profile();
 for(const card of document.querySelectorAll('.dashboard-block .kpi')){
   card.innerHTML=temp.querySelector('[data-metric="'+card.dataset.metric+'"]').innerHTML;
 }
 for(const selector of ['.countryhead .ticker','.profrows','.profiletrend']){
   $('.profile '+selector).innerHTML=temp.querySelector('.profile '+selector).innerHTML;
 }
 $('[data-block="trend"] .chartbox').innerHTML=overviewChart();
 $('.measures-body').innerHTML=measuresChart();
 $('.coverage-body').innerHTML=coverageBody();
}
function modal(title,body){stopMapPlayback();const d=$('#dialog');d.innerHTML='<header class="dialogtop"><h2>'+title+'</h2>'+actionIcon('close','x','Закрыть')+'</header><div class="pad">'+body+'</div>';if(!d.open)d.showModal()}
function searchResults(q){q=q.toLowerCase().trim();const arr=countries.filter(c=>(c.name+' '+c.iso+' '+c.en).toLowerCase().includes(q));return arr.length?arr.map(c=>'<button class="findrow" data-choose="'+c.iso+'">'+flag(c.iso)+' '+esc(c.name)+'<span>'+c.iso+'</span></button>').join(''):'<p class="empty">Страна не найдена.</p>'}
function search(){modal('Найти страну','<input class="find" type="search" placeholder="Название или код ISO" aria-label="Поиск страны" id="find"><div id="findlist">'+searchResults('')+'</div>');$('#find').focus()}
function cases(i){let c=Q.cases[i];modal(esc(c.title),'<p class="caps">'+esc(c.period)+'</p><p class="textblock" style="margin:12px 0">'+esc(c.summary)+'</p><a target="_blank" rel="noopener" href="'+esc(c.source)+'">'+esc(c.sourceLabel)+'</a>'+(i!==1?'<div class="footcontrols">'+button('Открыть страну','caseCountry'+i,'globe')+'</div>':''))}
function overviewOpts(){modal('Параметры карты и динамики','<div class="spaced"><label class="field">Режим карты '+select('change',[[0,'Уровень за год'],[1,'Изменение с начала периода']],+S.change)+'</label><div class="field">'+periodControls()+'</div><p class="note">Для изменения сравниваются начало периода и год карты. Единица для процентных рядов — процентный пункт.</p>'+button('Применить','applyOpts','check','btn accent')+'</div>')}
function unitLink(k){const src=D.vars[k]?.[1]||'',m=String(src).match(/WDI ([A-Z0-9.]+)/);if(m)return '<a href="https://data.worldbank.org/indicator/'+m[1]+'" target="_blank" rel="noopener">'+esc(src)+'</a>';if(/PWT/i.test(src))return '<a href="https://www.rug.nl/ggdc/productivity/pwt/" target="_blank" rel="noopener">Penn World Table 11.0</a>';if(/GTA|Global Trade Alert/i.test(src))return '<a href="https://globaltradealert.org/" target="_blank" rel="noopener">Global Trade Alert</a>';return esc(src)}
