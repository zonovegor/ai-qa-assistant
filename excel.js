// Inline strings prevent user input from becoming a spreadsheet formula.
async function excel({req,cases,issues,attempts=[]}){
 const zip=new JSZip()
 const xml=v=>String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const fields=['Предусловия','Тестовые данные','Severity','Priority','Причина']
 const extra=c=>[c.pre,c.data,c.severity,c.priority,c.reason].map(x=>x??'')
 const sheets=[
 ['Требования',[['ID','Текст','Связанные кейсы'],...req.map((s,i)=>['R'+(i+1),s,cases.filter(c=>c.id==='R'+(i+1)).map(c=>c.code).join(', ')||'Нет'])]],
 ['Проверки',[['ID','Требование','Тип','Шаги','Ожидаемый результат','Статус','Окружение','Факт',...fields],...cases.map(c=>[c.code,c.id,c.type,c.step,c.expected,c.status,c.env,c.actual,...extra(c)])]],
 ['Вопросы',[['Требование','Уточнение'],...issues.map(q=>[q.id,q.msg])]],
 ['Дефекты',[['ID','Окружение','Шаги','Ожидание','Факт',...fields],...cases.filter(c=>c.status==='Дефект').map(c=>[c.code,c.env,c.step,c.expected,c.actual,...extra(c)])]],
 ['Журнал',[['ID','Статус','Окружение','Шаги','Ожидание','Факт','Архивировано (UTC)',...fields],...attempts.map(c=>[c.code,c.status,c.env,c.step,c.expected,c.actual,c.archived,...extra(c)])]],
 ['Сводка',[['Статус','Количество'],...['Не проверен','Пройден','Дефект','Заблокирован','Пропущен'].map(s=>[s,cases.filter(c=>c.status===s).length]),['Всего',cases.length]]]]
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const links=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([t,f],i)=>'<Relationship Id="r'+i+'" Type="'+rel+'/'+t+'" Target="'+f+'"/>').join('')+'</Relationships>'
 const types='application/vnd.openxmlformats-officedocument.spreadsheetml.'
 zip.file('_rels/.rels',links([['officeDocument','xl/workbook.xml']]))
 zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="'+types+'worksheet+xml"/><Override PartName="/xl/workbook.xml" ContentType="'+types+'sheet.main+xml"/></Types>')
 zip.file('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([n],i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="r'+i+'"/>').join('')+'</sheets></workbook>')
 zip.file('xl/_rels/workbook.xml.rels',links(sheets.map((_,i)=>['worksheet','worksheets/sheet'+i+'.xml'])))
 sheets.forEach(([,rows],i)=>zip.file('xl/worksheets/sheet'+i+'.xml','<worksheet xmlns="'+ns+'"><cols><col min="1" max="1" width="15" customWidth="1"/><col min="2" max="13" width="52" customWidth="1"/></cols><sheetData>'+rows.map((row,y)=>'<row r="'+(y+1)+'">'+row.map((v,x)=>'<c r="'+String.fromCharCode(65+x)+(y+1)+'" t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'))
 return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
if(typeof module!=='undefined')module.exports=excel
