const $=id=>document.getElementById(id)
const examples=[
 'Пользователь входит по логину и паролю.\nЧисло билетов от 1 до 5 включительно.\nК заказу можно применить промокод.\nОплата должна проходить быстро.',
 'AI-ассистент отвечает по документам и приводит ссылку на источник.\nТолько редактор имеет доступ к загрузке.\nРазмер файла от 1 до 10 МБ включительно.',
 'Фильтр по датам показывает события за период.\nКоличество записей от 1 до 20.\nКоличество записей от 1 до 50.'
]
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let plan,tab=0,library=[],key='qa-plans-v1'
try{library=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
function persist(){
 try{localStorage.setItem(key,JSON.stringify(library))}catch{$('msg').textContent='Браузер не сохранил историю. Скачайте Excel.'}
}
function storePlan(){
 library=[plan,...library.filter(p=>p.uid!==plan.uid)].slice(0,10)
 persist()
}
function start(save=true){
 try{
  plan={...analyze($('source').value),uid:Date.now()}
  $('msg').textContent=''
  if(save)storePlan()
  tab=0;render()
 }catch(e){$('msg').textContent=e.message}
}
function editSource(){
 $('demo').selectedIndex=3
 $('msg').textContent='Изменения ещё не применены к плану.'
}
$('source').oninput=editSource
$('demo').onchange=()=>{$('source').value=examples[$('demo').selectedIndex];start()}
$('run').onclick=()=>start()
$('clear').onclick=()=>{$('source').value='';editSource();$('source').focus()}
function modal(title,html){
 $('heading').textContent=title
 $('inside').innerHTML=html
 $('popup').showModal()
}
$('close').onclick=()=>$('popup').close()
$('recent').onclick=()=>{
 modal('История',library.length?library.map((p,i)=>'<p><button data-open="'+i+'">'+esc(p.req[0])+'<br><small>'+new Date(p.uid).toLocaleString('ru')+' · '+p.cases.length+' проверок</small></button></p>').join('')+'<button id="forget">Удалить историю</button>':'<p>Составьте план или отметьте результат проверки.</p>')
 document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{
  plan=library[b.dataset.open];$('source').value=plan.req.join('\n');$('demo').selectedIndex=3;$('msg').textContent='';tab=0;render();$('popup').close()
 })
 if($('forget'))$('forget').onclick=()=>{if(confirm('Удалить все записи истории с этого устройства?')){library=[];persist();$('popup').close()}}
}
function archiveAttempt(c){
 if(c.status==='Не проверен')return
 ;(plan.attempts??=[]).push({...c,archived:new Date().toISOString()})
}
const statuses=['Не проверен','Пройден','Дефект','Заблокирован','Пропущен']
const emptyResult={env:'',actual:'',reason:'',severity:'',priority:''}
const labels={pre:'Предусловия',data:'Тестовые данные',step:'Шаги',expected:'Ожидаемый результат',actual:'Фактический результат',env:'Окружение',severity:'Severity',priority:'Priority',reason:'Причина'}
function details(c){
 const lines=['pre','data','severity','priority','reason'].filter(k=>c[k]).map(k=>labels[k]+' — '+c[k])
 return lines.length?'<div class="caseInfo">'+esc(lines.join('\n'))+'</div>':''
}
$('addCase').onclick=()=>edit(-1)
function edit(i,next){
 const fresh=i<0
 const c=fresh?{code:'TC-'+String(plan.cases.length+1).padStart(2,'0'),id:'R1',type:'Позитивный',status:statuses[0],...emptyResult}:plan.cases[i]
 const status=next||c.status,bug=status==='Дефект',paused=statuses.slice(3).includes(status)
 const values={...c,...(next?emptyResult:{})}
 const required=new Set(['step','expected',...(bug?['actual','severity','priority']:paused?['reason']:[])])
 const fields=[]
 function field(k,options,label=labels[k]){
  fields.push(k)
  const attr=' id="'+k+'"'+(required.has(k)?' required':'')
  const control=options?'<select'+attr+'>'+options.map(([v,t])=>'<option value="'+esc(v)+'"'+(v===values[k]?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':
   '<textarea'+attr+' rows="2" maxlength="900">'+esc(values[k]||'')+'</textarea>'
  return '<label>'+label+(required.has(k)?' *':'')+control+'</label>'
 }
 const choices=items=>[['','Выберите значение'],...items.map(v=>[v,v])]
 const link=fresh?field('id',plan.req.map((r,j)=>['R'+(j+1),'R'+(j+1)+' · '+r]),'Требование')+
 field('type',['Позитивный','Негативный','Граничный','Другой'].map(v=>[v,v]),'Тип проверки'):'<p>'+esc(c.id+' · '+plan.req[c.id.slice(1)-1])+'</p>'
 const definition=['pre','data','step','expected']
 const form=link+definition.map(k=>field(k)).join('')+
 (fresh?'':paused?field('reason'):field('env')+field('actual'))+
 (bug?field('severity',choices(['Blocker','Critical','Major','Minor','Trivial']))+field('priority',choices(['High','Medium','Low'])):'')
 const hint=!next&&c.status!==statuses[0]?'<p>При изменении сценария текущий результат перейдёт в журнал. Кейс потребуется проверить заново.</p>':''
 modal(c.code+' · '+(fresh?'Новый тест-кейс':status),'<form id="editor">'+hint+form+'<button class="primary">Сохранить</button></form>')
 $('popup').scrollTop=0
 $('editor').onsubmit=e=>{
  e.preventDefault()
  const patch={}
  for(const k of fields){
   patch[k]=$(k).value.trim()
   if(required.has(k)&&!patch[k]){$(k).focus();return}
  }
  const changed=definition.some(k=>patch[k]!== (c[k]||''))
  if(next||fields.some(k=>patch[k]!== (c[k]||'')))archiveAttempt(c)
  Object.assign(c,emptyResult,patch,{status})
  if(!next&&!fresh&&changed&&status!==statuses[0])Object.assign(c,emptyResult,{status:statuses[0]})
  if(fresh){plan.cases.push(c);tab=0}
  storePlan();$('popup').close();render()
  if(fresh)$('results').lastElementChild?.scrollIntoView({block:'center'})
 }
}
function render(){
 const {cases,req,issues}=plan,bugs=cases.filter(c=>c.status==='Дефект'),done=cases.filter(c=>['Пройден','Дефект'].includes(c.status))
 const covered=req.filter((_,i)=>cases.some(c=>c.id==='R'+(i+1))).length
 $('title').textContent='Результаты'
 $('count').textContent='Проверено '+done.length+' из '+cases.length
 $('stats').innerHTML='<strong>'+covered+'/'+req.length+'</strong> требований с кейсами · <strong>'+issues.length+'</strong> вопросов'+statuses.slice(3).map(s=>' · '+(s==='Пропущен'?'Пропущено ':'Заблокировано ')+cases.filter(c=>c.status===s).length).join('')
 $('tabs').innerHTML=['Тест-кейсы','Чек-лист','Вопросы','Дефекты ('+bugs.length+')','Покрытие','Журнал'].map((v,i)=>'<button data-tab="'+i+'" class="'+(i===tab?'active':'')+'">'+v+'</button>').join('')
 const ref=id=>esc(req[+id.slice(1)-1])
 $('results').innerHTML=tab===0?cases.map((c,i)=>'<article><div class="bar"><em>'+c.code+' / '+c.id+'</em><mark class="'+(c.type==='Негативный'?'warn':'')+'">'+esc(c.type)+'</mark></div><small>'+ref(c.id)+'</small><p><strong>'+esc(c.step)+'</strong></p><p>'+esc(c.expected)+'</p>'+details(c)+'<div class="bar"><button data-edit="'+i+'">Изменить</button><select aria-label="Статус '+c.code+'" data-status="'+i+'">'+statuses.map(s=>'<option '+(s===c.status?'selected':'')+'>'+s+'</option>').join('')+'</select></div></article>').join('')||'Посмотрите вкладку «Вопросы».':
 tab===1?cases.map((c,i)=>'<article><label><input type="checkbox" data-check="'+i+'" '+(c.status==='Пройден'?'checked':'')+(statuses.slice(2).includes(c.status)?' disabled':'')+'>'+c.code+' · '+esc(c.step)+'</label><p>'+esc(c.expected)+'</p>'+details(c)+'<small>'+c.status+'</small></article>').join('')||'Нет проверок':
 tab===2?issues.map(q=>'<article><em>'+q.id+'</em> '+ref(q.id)+'<p>'+esc(q.msg)+'</p></article>').join('')||'Правила не нашли вопросов. Проверьте требования вручную.':
 tab===5?(plan.attempts||[]).slice().reverse().map(c=>'<article><strong>'+esc(c.status)+'</strong> · '+esc(new Date(c.archived).toLocaleString('ru'))+details(c)+'<pre>'+esc([c.code+' · '+c.step,c.expected,c.env,c.actual].filter(Boolean).join('\n'))+'</pre></article>').join('')||'Здесь появятся предыдущие результаты после изменения статуса или правки выполненного кейса.':
 tab===3?bugs.map(c=>'<article><pre>'+esc(report(c,req[c.id.slice(1)-1]))+'</pre><button data-edit="'+cases.indexOf(c)+'">Изменить</button></article>').join('')||'Выберите «Дефект» в статусе тест-кейса и опишите наблюдение.':
 '<p>Учитывается наличие сценария для требования. Это не оценка полноты тестирования.</p>'+req.map((v,i)=>{const row=cases.filter(c=>c.id==='R'+(i+1));return '<article>R'+(i+1)+' · '+esc(v)+'<p>'+ (row.map(c=>c.code+' — '+c.status).join(' · ')||'Нет сценария')+'</p></article>'}).join('')
}
$('tabs').onclick=e=>{if(e.target.dataset.tab){tab=+e.target.dataset.tab;render()}}
$('results').onclick=e=>{if(e.target.dataset.edit)edit(+e.target.dataset.edit)}
$('results').onchange=e=>{
 const el=e.target,i=+(el.dataset.status??el.dataset.check),c=plan.cases[i]
 if(statuses.slice(2).includes(el.value)){const next=el.value;el.value=c.status;edit(i,next);return}
 archiveAttempt(c)
 Object.assign(c,emptyResult)
 c.status=el.type==='checkbox'?(el.checked?'Пройден':'Не проверен'):el.value
 storePlan();render()
}
$('download').onclick=async()=>{
 try{
 const a=document.createElement('a');a.href=URL.createObjectURL(await excel(plan));a.download='QA-plan.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 }catch{$('msg').textContent='Не удалось создать файл. Проверьте загрузку JSZip.'}
}
$('source').value=examples[0];start(false)
