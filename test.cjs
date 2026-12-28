const test=require('node:test'),assert=require('node:assert/strict')
const {analyze,report}=require('./engine')
global.JSZip=require('./jszip.min')
test('пустой ввод и лимит',()=>{assert.throws(()=>analyze(' '));assert.throws(()=>analyze('x\n'.repeat(31)))})
test('границы',()=>assert.deepEqual(analyze('От 1 до 3').cases.map(c=>c.type),['Граница','Граница','Негативный','Негативный','Позитивный']))
test('обратные границы',()=>assert.equal(analyze('От 8 до 2').cases.length,0))
test('неизвестная область',()=>assert.equal(analyze('xyz').issues.length,1))
test('различные лимиты',()=>assert.equal(analyze('Лимит 10\nЛимит 20').issues.some(q=>q.msg.includes('противоречие')),true))
test('проверка AI и неопределённость',()=>{const p=analyze('AI-ассистент отвечает быстро');assert.equal(p.issues.length,1);assert.match(p.cases[0].step,/Трижды/)})
test('экспорт и отчёт',async()=>{let p=analyze('Вход по паролю');let c=p.cases[0];c.status='Дефект';c.actual='=1+1 & <test>';assert.ok(report(c,p.req[0]).includes(c.actual));const f=await require('./excel')(p);const zip=await JSZip.loadAsync(await f.arrayBuffer());assert.match(await zip.file('xl/worksheets/sheet3.xml').async('string'),/=1\+1 &amp; &lt;test&gt;/)})
test('явные адреса строк и ячеек Excel',async()=>{
 const file=await require('./excel')(analyze('Оплата картой'))
 const zip=await JSZip.loadAsync(await file.arrayBuffer())
 const sheet=await zip.file('xl/worksheets/sheet1.xml').async('string')
 assert.match(sheet,/<row r="2"><c r="A2"/)
 assert.match(sheet,/<c r="F2"/)
})

test('#1 запрет входа имеет приоритет над шаблоном',()=>{
 const a=analyze('Вход по паролю запрещён.')
 assert.deepEqual(a.cases.map(c=>c.type),['Негативный'])
 assert.match(a.cases[0].expected,/сессия не создана/)
 assert.equal(analyze('Вход по паролю разрешён').cases.length,2)
})

test('#2 запрещённый возврат не зачисляет деньги',()=>{
 const p=analyze('Возврат билетов запрещён.')
 assert.equal(p.cases.length,1)
 assert.match(p.cases[0].expected,/зачисления нет/)
 assert.equal(analyze('Возврат билетов разрешён').cases.length,2)
})

test('#3 рубли, десятичная точка и запятая',()=>{
 for(const v of ['2,5','2.5']){
  const a=analyze('Стоимость от 1 до '+v+' рубля включительно.')
  assert.deepEqual(a.cases.slice(0,4).map(c=>c.step.split(' ')[2]),['1,00','2,50','0,99','2,51'])
 }
})

test('#4 открытый интервал и пустое множество',()=>{
 const p=analyze('От 1 до 5, не включая границы.')
 assert.deepEqual(p.cases.slice(0,4).map(c=>[c.step.split(' ')[2],c.type]),[['2','Граница'],['4','Граница'],['1','Негативный'],['5','Негативный']])
 assert.equal(analyze('От 1 до 2 не включительно').cases.length,0)
})

test('#5 права гостя и направление передачи',()=>{
 const a=analyze('Гость может скачать файл.\nГостю запрещено скачивать файл.')
 assert.equal(a.cases.length,0)
 assert.ok(a.issues.some(q=>q.id==='R2'&&q.msg.includes('R1')))
 assert.match(analyze('Гость может скачать файл.').cases[0].step,/Скачать/)
})

test('#6 отделяем единицы от служебных слов',()=>{
 assert.ok(analyze('Билеты от 1 до 5 включительно.').cases.every(c=>!c.step.includes('включительно')))
 assert.match(analyze('Файл от 1 до 5 МБ включительно').cases[0].step,/МБ$/)
})

test('#7 факт дефекта сохраняется в журнале, истории и Excel после ретеста',async()=>{
 const elements={},vm=require('node:vm')
 let saved
 const ctx=vm.createContext({analyze,report,document:{getElementById:id=>elements[id]??={}},localStorage:{getItem(){},setItem(k,s){saved=JSON.parse(s)}}})
 vm.runInContext(require('node:fs').readFileSync(__dirname+'/app.js','utf8'),ctx)
 vm.runInContext("Object.assign(plan.cases[0],{status:'Дефект',actual:'Сбой',env:'QA'});storePlan()",ctx)
 elements.results.onchange({target:{dataset:{status:'0'},value:'Пройден'}})
 const p=saved[0]
 assert.equal(p.cases[0].actual,'')
 assert.equal(p.cases[0].status,'Пройден')
 assert.equal(p.attempts[0].actual,'Сбой')
 elements.tabs.onclick({target:{dataset:{tab:'5'}}})
 assert.match(elements.results.innerHTML,/Сбой/)
 const file=await require('./excel')(p)
 const zip=await JSZip.loadAsync(await file.arrayBuffer())
 assert.match(await zip.file('xl/worksheets/sheet4.xml').async('string'),/Сбой/)
 assert.doesNotMatch(await zip.file('xl/worksheets/sheet3.xml').async('string'),/Сбой/)
})

test('#8 знаковые температуры',()=>{
 for(const sign of ['-','−']){
 const p=analyze('Температура от '+sign+'5 до 5 °C включительно.')
 assert.deepEqual(p.cases.slice(0,4).map(c=>c.step),[-5,5,-6,6].map(x=>'Проверить значение '+x+' °C'))
 }
})

test('#9 согласие на отправку письма',()=>{
 const p=analyze('AI-ассистент должен запросить подтверждение перед отправкой письма.')
 assert.equal(p.cases.length,4)
 assert.match(p.cases[0].expected,/ровно одно/)
 assert.match(p.cases[3].expected,/Дубликат/)
 assert.equal(analyze('Отправить письмо без подтверждения').cases.length,0)
})

test('#10 внутреннее значение без дублей',()=>{
 const a=analyze('От 1 до 10 включительно.').cases
 assert.equal(a[4].step,'Проверить значение 5')
 assert.equal(a[4].expected,'Значение принято')
 assert.equal(analyze('От 3 до 3 включительно').cases.length,3)
 assert.equal(analyze('От 3 до 4 включительно').cases.length,4)
})

test('#11 длина и алфавит цифрового кода',()=>{
 const a=analyze('Код подтверждения содержит ровно 6 цифр.').cases
 assert.deepEqual(a.slice(0,3).map(c=>c.step),[5,6,7].map(n=>'Ввести код из '+n+' цифр'))
 assert.equal(a[1].type,'Позитивный')
 assert.match(a[3].step,/буквой/)
 assert.equal(analyze('Код содержит ровно 0 цифр').cases.length,0)
})
