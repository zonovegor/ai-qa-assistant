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
 const {code,step,expected,status,env,actual}=c
 ;(plan.attempts??=[]).push({code,step,expected,status,env,actual,archived:new Date().toISOString()})
}
function edit(i,defect=false){
 const c=plan.cases[i]
 modal(c.code+' · '+c.id,'<p>'+esc(plan.req[c.id.slice(1)-1])+'</p><form id="editor"><label>Шаги<textarea maxlength="900" required id="step">'+esc(c.step)+'</textarea></label><label>Ожидаемый результат<textarea maxlength="900" required id="expected">'+esc(c.expected)+'</textarea></label><label>Окружение<input id="env" maxlength="150" placeholder="Браузер, ОС, сборка" value="'+esc(c.env)+'"></label><label>Фактический результат<textarea id="actual" maxlength="900" placeholder="Что произошло?">'+esc(c.actual)+'</textarea></label><button class="primary">Сохранить'+(defect?' дефект':' изменения')+'</button></form>')
 $('actual').required=defect||c.status==='Дефект'
 $('editor').onsubmit=e=>{
  e.preventDefault()
  for(const k of ['step','expected','actual','env'])if($(k).required&&!$(k).value.trim()){ $(k).focus();return }
  const changed=c.step!==$('step').value.trim()||c.expected!==$('expected').value.trim()
  if(changed||defect||c.actual!==$('actual').value.trim()||c.env!==$('env').value.trim())archiveAttempt(c)
  if(!defect&&changed)c.status='Не проверен'
  for(const k of ['step','expected','actual','env'])c[k]=$(k).value.trim()
  if(defect)c.status='Дефект'
  else if(changed){c.actual='';c.env=''}
  storePlan();$('popup').close();render()
 }
}
function render(){
 const {cases,req,issues}=plan,bugs=cases.filter(c=>c.status==='Дефект'),done=cases.filter(c=>c.status!=='Не проверен')
 const covered=req.filter((_,i)=>cases.some(c=>c.id==='R'+(i+1))).length
 $('title').textContent='Результаты'
 $('count').textContent='Проверено '+done.length+' из '+cases.length
 $('stats').innerHTML='<strong>'+covered+'/'+req.length+'</strong> требований с кейсами · <strong>'+issues.length+'</strong> вопросов'
 $('tabs').innerHTML=['Тест-кейсы','Чек-лист','Вопросы','Дефекты ('+bugs.length+')','Покрытие','Журнал'].map((v,i)=>'<button data-tab="'+i+'" class="'+(i===tab?'active':'')+'">'+v+'</button>').join('')
 const ref=id=>esc(req[+id.slice(1)-1])
 $('results').innerHTML=tab===0?cases.map((c,i)=>'<article><div class="bar"><em>'+c.code+' / '+c.id+'</em><mark class="'+(c.type==='Негативный'?'warn':'')+'">'+c.type+'</mark></div><small>'+ref(c.id)+'</small><p><strong>'+esc(c.step)+'</strong></p><p>'+esc(c.expected)+'</p><div class="bar"><button data-edit="'+i+'">Изменить</button><select aria-label="Статус '+c.code+'" data-status="'+i+'">'+['Не проверен','Пройден','Дефект'].map(s=>'<option '+(s===c.status?'selected':'')+'>'+s+'</option>').join('')+'</select></div></article>').join('')||'Посмотрите вкладку «Вопросы».':
 tab===1?cases.map((c,i)=>'<article><label><input type="checkbox" data-check="'+i+'" '+(c.status==='Пройден'?'checked':'')+(c.status==='Дефект'?' disabled':'')+'>'+c.code+' · '+esc(c.step)+'</label><p>'+esc(c.expected)+'</p><small>'+c.status+'</small></article>').join('')||'Нет проверок':
 tab===2?issues.map(q=>'<article><em>'+q.id+'</em> '+ref(q.id)+'<p>'+esc(q.msg)+'</p></article>').join('')||'Правила не нашли вопросов. Проверьте требования вручную.':
 tab===5?(plan.attempts||[]).slice().reverse().map(c=>'<article><strong>'+esc(c.status)+'</strong> · '+esc(new Date(c.archived).toLocaleString('ru'))+'<pre>'+esc([c.code+' · '+c.step,c.expected,c.env,c.actual].filter(Boolean).join('\n'))+'</pre></article>').join('')||'Здесь появятся предыдущие результаты после изменения статуса или правки выполненного кейса.':
 tab===3?bugs.map(c=>'<article><pre>'+esc(report(c,req[c.id.slice(1)-1]))+'</pre><button data-edit="'+cases.indexOf(c)+'">Изменить</button></article>').join('')||'Выберите «Дефект» в статусе тест-кейса и опишите наблюдение.':
 '<p>Учитывается наличие сценария для требования. Это не оценка полноты тестирования.</p>'+req.map((v,i)=>{const row=cases.filter(c=>c.id==='R'+(i+1));return '<article>R'+(i+1)+' · '+esc(v)+'<p>'+ (row.map(c=>c.code+' — '+c.status).join(' · ')||'Нет сценария')+'</p></article>'}).join('')
}
$('tabs').onclick=e=>{if(e.target.dataset.tab){tab=+e.target.dataset.tab;render()}}
$('results').onclick=e=>{if(e.target.dataset.edit)edit(+e.target.dataset.edit)}
$('results').onchange=e=>{
 const el=e.target,i=+(el.dataset.status??el.dataset.check),c=plan.cases[i]
 if(el.value==='Дефект'){el.value=c.status;edit(i,true);return}
 archiveAttempt(c)
 c.actual='';c.env=''
 c.status=el.type==='checkbox'?(el.checked?'Пройден':'Не проверен'):el.value
 storePlan();render()
}
$('download').onclick=async()=>{
 try{
 const a=document.createElement('a');a.href=URL.createObjectURL(await excel(plan));a.download='QA-plan.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 }catch{$('msg').textContent='Не удалось создать файл. Проверьте загрузку JSZip.'}
}
$('source').value=examples[0];start(false)
