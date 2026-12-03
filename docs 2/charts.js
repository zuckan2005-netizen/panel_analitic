const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const num=(v,d=2)=>finite(v)?v.toLocaleString('ru-RU',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
const signed=(v,d=2)=>finite(v)?(v>0?'+':'')+num(v,d):'—';
const icon=n=>'<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(ICONS[n]||'')+'</svg>';
function pathLine(points){let path='',move=true;for(const p of points){if(!p){move=true;continue}path+=(move?'M':'L')+p[0].toFixed(2)+' '+p[1].toFixed(2)+' ';move=false}return path}
function spark(arr,clr){const v=arr.filter(finite);if(v.length<2)return '';const lo=Math.min(...v),hi=Math.max(...v),pts=arr.map((n,i)=>finite(n)?[1+i*88/(arr.length-1),30-(n-lo)/(hi-lo||1)*23]:null);return '<svg class="spark" viewBox="0 0 92 34" preserveAspectRatio="none" aria-hidden="true"><path d="'+pathLine(pts)+'" fill="none" stroke="'+clr+'" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'}
let chartId=0;
function lineChart({years,series,active,unit='',label='',height=190,band=null,zero=false,yearAction=false,axisPrefix='',width=650}){
 const vals=series.flatMap(s=>s.values).concat(band?band.flat():[]).filter(finite);
 if(!vals.length||!years.length)return '<p class="empty">В выбранном интервале данных нет.</p>';
 const c='chart'+(++chartId),W=width,H=height,L=56,R=14,T=16,B=26;let lo=Math.min(...vals),hi=Math.max(...vals);if(zero){lo=Math.min(lo,0);hi=Math.max(hi,0)}
 let pad=(hi-lo)*.1||Math.max(Math.abs(hi)*.07,0.25);lo-=pad;hi+=pad;
 const x=i=>years.length===1?(L+W-R)/2:L+i/(years.length-1)*(W-L-R),y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
 let grid='',ticks='',shapes='';
 for(let i=0;i<4;i++){const value=lo+(hi-lo)*i/3;grid+='<path d="M'+L+' '+y(value)+'H'+(W-R)+'" stroke="#293749" stroke-dasharray="3 4"/><text x="'+(L-8)+'" y="'+(y(value)+4)+'" text-anchor="end" fill="#92a5ba" font-size="12">'+num(value,hi-lo>15?0:1)+'</text>'}
 let every=Math.max(1,Math.ceil((years.length-1)/5));years.forEach((v,i)=>{if((i%every===0&&i!==years.length-2)||i===years.length-1)ticks+='<text x="'+x(i)+'" y="'+(H-4)+'" text-anchor="middle" fill="#92a5ba" font-size="12">'+axisPrefix+v+'</text>'});
 if(lo<0&&hi>0)grid+='<path d="M'+L+' '+y(0)+'H'+(W-R)+'" stroke="#718195" stroke-dasharray="4 4"/>';
 if(band&&band[0].every(finite)&&band[1].every(finite)){
 let pts=band[0].map((v,i)=>[x(i),y(v)]).concat(band[1].map((v,i)=>[x(i),y(v)]).reverse());shapes+='<path d="'+pathLine(pts)+'Z" fill="'+series[0].color+'" opacity=".14"/>';
 }
 series.forEach(s=>{let pts=s.values.map((v,i)=>finite(v)?[x(i),y(v)]:null);shapes+='<path d="'+pathLine(pts)+'" fill="none" stroke="'+s.color+'" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"/>';pts.forEach((p,i)=>{if(p&&(years.length<=12||years[i]===active||(!pts[i-1]&&!pts[i+1])))shapes+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(years[i]===active?4:2.7)+'" fill="'+s.color+'" stroke="#101c29" stroke-width="1"/>'})});
 let focus=years.indexOf(active),hover='';if(focus>=0)grid+='<path d="M'+x(focus)+' '+T+'V'+(H-B)+'" stroke="#7ea69f" stroke-dasharray="3 4"/>';
 years.forEach((yr,i)=>{let nx=i===0?L:(x(i-1)+x(i))/2,end=i===years.length-1?W-R:(x(i)+x(i+1))/2;let txt=axisPrefix+yr+' · '+series.map(s=>s.label+' '+num(s.values[i])+' '+unit).join(' · ');
 hover+='<rect class="hot" x="'+nx+'" y="'+T+'" width="'+Math.max(1,end-nx)+'" height="'+(H-T-B)+'" fill="transparent" data-chartx="'+x(i)+'" '+(yearAction?'data-pickyear="'+yr+'" ':'')+'data-tip="'+esc(txt)+'"/>'});
 return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(label)+'"><title>'+esc(label)+'</title>'+grid+ticks+shapes+'<line class="cross" x1="0" x2="0" y1="'+T+'" y2="'+(H-B)+'" stroke="#bce5da" opacity="0" pointer-events="none"/>'+hover+'</svg><div class="chart-legend">'+series.map(s=>'<span style="--c:'+s.color+'">'+esc(s.label)+'</span>').join('')+(band?'<span style="--c:#35584f">90% ДИ</span>':'')+'</div>';
}
