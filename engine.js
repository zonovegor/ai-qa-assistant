// Each prototype supplies vocabulary and a pair of reviewable test templates.
const topics = [
 ['Вход','вход войти авторизация логин пароль учётная запись пользователь входит аутентификация login password sign in',
 'Войти с действующей парой логина и пароля','Открыта сессия нужного пользователя',
 'Заменить пароль неверным и повторить вход','Сессия не создана, отображается ошибка'],
 ['Оплата','оплата платеж оплатить деньги карта списание покупка оплачен заказ payment checkout',
 'Оплатить тестовый заказ картой с успешным ответом банка','Сумма совпадает с заказом, платёж один',
 'Отклонить платёж на тестовом стенде','Заказ не помечен оплаченным, повторная попытка доступна'],
 ['Возврат','возврат вернуть возмещение возвращать деньги билет refund',
 'Оформить возврат оплаченного заказа в допустимый срок','Статус обновлён, сумма возврата соответствует условиям',
 'Повторно отправить возврат для того же заказа','Повторного зачисления нет'],
 ['Доступ','роль права доступ администратор пользователь только редактор гость чужой permissions access admin',
 'Выполнить операцию под разрешённой ролью','Операция выполнена в рамках прав',
 'Повторить действие под ролью без разрешения','Доступ закрыт, состояние объекта не изменилось'],
 ['Период','дата даты конец раньше начала диапазон календарь период фильтр date range',
 'Задать начало 10 мая и конец 11 мая одного года','Показаны записи в пределах периода',
 'Задать начало 11 мая и конец 10 мая одного года','Видна ошибка диапазона, выборка не обновилась'],
 ['Промокод','промокод скидка купон discount promo',
 'Применить действующий код к подходящему заказу','Итог уменьшен по условиям акции',
 'Применить просроченный код','Скидка не применена, показано объяснение'],
 ['Почта','email электронная почта e-mail адрес письма',
 'Ввести qa@example.org и отправить форму','Адрес принят',
 'Ввести qa@ и отправить форму','Подсвечена ошибка формата, форма не отправлена'],
 ['Поиск','поиск искать найти результаты выдача search',
 'Найти существующую запись по точному названию','Запись есть в выдаче',
 'Повторить поиск по отсутствующему названию','Показано пустое состояние без старых результатов'],
 ['AI-ассистент','ассистент чат бот агент модель llm ai отвечает ответ источник документы нейросеть',
 'Трижды задать вопрос, ответ на который есть в контрольном документе','Сравнить факты и ссылки с документом во всех ответах. Формулировки могут отличаться',
 'Запросить факт, которого нет в предоставленных источниках','Система указывает на нехватку данных и не выдумывает источник'],
 ['Файл','загрузка загрузить файл вложение прикрепить pdf upload',
 'Загрузить файл разрешённого типа и размера','Вложение открывается и совпадает с исходным',
 'Отправить файл неподдерживаемого типа','Видна причина отказа, вложение не сохранено']
]
function vector(text){
 const grams=new Set()
 for(const word of text.toLowerCase().replaceAll('ё','е').match(/[\p{L}\d]+/gu)||[]){
  const s=' '+word+' '
  for(let i=0;i<s.length-2;i++)grams.add(s.slice(i,i+3))
 }
 return grams
}
const prototypes=topics.map(t=>vector(t[1]))
function predict(line){
 const a=vector(line)
 let best=-1,score=0
 prototypes.forEach((b,i)=>{
  let hits=0
  for(const g of a)if(b.has(g))hits++
  const sim=hits/Math.sqrt(a.size*b.size)
  if(hits>=4&&sim>score){score=sim;best=i}
 })
 return score>=0.105?topics[best]:null
}
function analyze(text){
 const req=text.split(/\n+/).map(x=>x.trim()).filter(Boolean)
 if(!req.length||req.length>30||text.length>5000)throw Error('Нужно от 1 до 30 требований и не более 5000 символов.')
 const cases=[],issues=[],limits=new Map()
 req.forEach((line,index)=>{
  const id='R'+(index+1),topic=predict(line)
  const issue=msg=>issues.push({id,msg})
  const add=(type,step,expected)=>cases.push({id,code:'TC-'+String(cases.length+1).padStart(2,'0'),type,step,expected,status:'Не проверен',actual:'',env:''})
  const vague=line.match(/быстро|удобн[а-яё]*|своевременно|корректно|несколько|мгновенно|оперативно|fast\b/i)
  if(vague)issue('«'+vague[0]+'» — какой измеримый критерий использовать?')
  if(/дата|период|диапазон/i.test(line)&&!/включ|исключ/i.test(line))issue('Входят ли обе граничные даты в выборку? Какой часовой пояс использовать?')
  const key=line.toLowerCase().replace(/\s+/g,' ').replace(/[.!]$/,'').replace(/\d+/g,'#').replace(/ не /g,' ')
  if(limits.has(key)){
   const ref=limits.get(key)
   issue((ref.line===line?'Повтор ':'Возможное противоречие с ')+ref.id+' — сравните формулировки.')
  }else limits.set(key,{id,line})
  // Work on a scaled integer grid to avoid floating point boundary errors.
  const m=line.match(/от\s+([-−]?\d+(?:[.,]\d+)?)\s+до\s+([-−]?\d+(?:[.,]\d+)?)(?![\d]|[,.]\d)\s*([а-яёa-z%₽°]*)/i)
  if(m){
   const [,low,high,unit]=m
   const u=/^(включительно|включая|исключая|не|и|или)$/i.test(unit)?'':unit
   const precision=Math.max(/^руб|₽/i.test(u)?2:0,...[low,high].map(v=>v.split(/[.,]/)[1]?.length||0))
   const scale=10**precision
   const scaled=v=>Math.round(Number(v.replace('−','-').replace(',','.'))*scale)
   const l=scaled(low),h=scaled(high)
   if(precision>6||![l-1,h+1,h-l].every(Number.isSafeInteger)){issue('Уточните точность числового ограничения.');return}
   if(l>h){issue('Минимум превышает максимум. Согласуйте границы.');return}
   const fmt=x=>(x/scale).toFixed(precision).replace('.',',')
   const exclusive=/не включая границ|исключая границ|не включительно|строго между/i.test(line)
   if(exclusive&&h-l<2){issue('В открытом интервале нет допустимых значений при шаге '+fmt(1));return}
   if(!exclusive&&!/включительно/i.test(line))issue('Уточните включение границ. Черновик включает обе, шаг '+fmt(1)+'.')
   const valid=exclusive?[l+1,h-1]:[l,h],invalid=exclusive?[l,h]:[l-1,h+1]
   const middle=valid[0]+Math.floor((valid[1]-valid[0])/2)
   const interior=middle>valid[0]&&middle<valid[1]?[middle]:[]
   for(const x of new Set([...valid,...invalid,...interior])){
    const ok=valid.includes(x)||interior.includes(x)
    add(interior.includes(x)?'Позитивный':ok?'Граница':'Негативный',('Проверить значение '+fmt(x)+' '+u).trim(),ok?'Значение принято':'Значение отклонено, причина видна')
   }
   return
  }
  const blocked=/запрещ[её]н|запреща|нельзя|не разреш[её]н|не допускается/i.test(line)
  if(blocked && /вход|войти|авторизац/i.test(line) && /парол/i.test(line)){
   add('Негативный','Попробовать войти с действующим паролем','Вход по паролю отклонён, сессия не создана')
   return
  }
  if(blocked && /возврат|вернуть/i.test(line)){
   add('Негативный','Запросить возврат оплаченного заказа','Возврат отклонён, статус заказа не изменился, зачисления нет')
   return
  }
  if(/гост[ьюя]/i.test(line)&&/скач/i.test(line)&&/файл/i.test(line)){
   const conflict=req.findIndex(v=>/гост[ьюя]/i.test(v)&&/скач/i.test(v)&&/файл/i.test(v)&&/запрещ[её]н|нельзя|не может/i.test(v)!==/запрещ[её]н|нельзя|не может/i.test(line))
   if(conflict!==-1){issue('Возможный конфликт прав с R'+(conflict+1)+'. Уточните доступ гостя к скачиванию.');return}
   const deny=blocked||/не может/i.test(line)
   add(deny?'Негативный':'Позитивный','Скачать файл как гость',deny?'Файл не выдан':'Скачанный файл совпадает с оригиналом')
   return
  }
  if(/подтвержд|согласи/i.test(line)&&/отправ/i.test(line)&&/письм|почт/i.test(line)){
   if(/без подтвержд|не требуется|не должен/i.test(line)){issue('Уточните, требуется ли согласие на отправку письма.');return}
   add('Позитивный','Попросить отправить письмо и подтвердить отправку','До подтверждения письмо не отправлено, после согласия отправлено ровно одно письмо')
   add('Негативный','Отказаться от отправки при запросе подтверждения','После отказа письмо не отправлено')
   add('Негативный','Оставить запрос подтверждения без ответа','Без подтверждения письмо не отправлено')
   add('Негативный','Подтвердить отправку повторно','Дубликат письма не отправлен')
   return
  }
  const exact=line.match(/ровно\s+(\d+)\s+цифр/i)
  if(exact){
   const n=Number(exact[1])
   if(!n||!Number.isSafeInteger(n+1)){issue('Уточните допустимую длину кода.');return}
   for(const len of [n-1,n,n+1]){
    add(len===n?'Позитивный':'Негативный','Ввести код из '+len+' цифр',len===n?'Формат кода принят':'Ошибка длины кода')
   }
   add('Негативный','В коде длиной '+n+' заменить одну цифру буквой','Ошибка формата кода')
   return
  }
  if(topic){
   add('Позитивный',topic[2],topic[3]);add('Негативный',topic[4],topic[5])
  }else issue('Не удалось подобрать сценарий. Уточните действие, данные и ожидаемый результат.')
 })
 return {req,cases,issues}
}
function report(c,req){
 return [c.code+' · '+c.step,'Требование — '+req,...[['severity','Severity'],['priority','Priority'],['pre','Предусловия'],['data','Тестовые данные']].filter(([k])=>c[k]).map(([k,label])=>label+' — '+c[k]),'Окружение — '+(c.env||'уточнить'),'Шаги — '+c.step,'Ожидалось — '+c.expected,'Фактически — '+(c.actual||'заполнить наблюдение')].join('\n')
}
if(typeof module!=='undefined')module.exports={analyze,report}
