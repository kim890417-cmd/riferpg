(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GodsaengSync=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;const [y,m,d]=value.split('-').map(Number);const dt=new Date(y,m-1,d);return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d?value:null;}
 function extractDate(text,now=new Date()){
  let m=String(text).match(/\b(20\d{2})[.\/-](\d{1,2})[.\/-](\d{1,2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?\b/);
  if(m)return {date:validDate(`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`),match:m[0]};
  m=String(text).match(/(?:^|\s|기한\s*[:：]?|마감\s*[:：]?)(\d{1,2})[.\/](\d{1,2})(?=\s|$|[)\]])/);
  if(m){let y=now.getFullYear();if(now.getMonth()+1-Number(m[1])>6)y++;return {date:validDate(`${y}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`),match:m[0].trim()};}
  return {date:null,match:''};
 }
 const taskTypes=new Set(['to_do','bulleted_list_item','numbered_list_item']);
 function parseBlocks(blocks,now=new Date()){
  const byParent=new Map();for(const b of blocks){if(!byParent.has(b.parentId))byParent.set(b.parentId,[]);byParent.get(b.parentId).push(b);}
  const inherited=new Map(),headings=new Map(),contexts=new Map();const results=[];
  const byId=new Map(blocks.map(b=>[b.id,b]));
  function context(parentId){const stack=headings.get(parentId)||[];return stack.length?stack[stack.length-1]:contexts.get(parentId)||{destination:'buffer',date:null};}
  for(const b of blocks){
   if(/^heading_/.test(b.type)){
    const level=Number(b.type.slice(-1)),stack=headings.get(b.parentId)||[];
    while(stack.length&&stack[stack.length-1].level>=level)stack.pop();
    const base=stack.length?stack[stack.length-1]:contexts.get(b.parentId)||{destination:'buffer',date:null};
    const label=String(b.text||'').replace(/\s/g,'');
    const destination=/오늘(?:의)?할일/.test(label)?'today':/비축분/.test(label)?'buffer':/주간(?:할일|목표|계획)/.test(label)?'weekly':/월간(?:할일|목표|계획)/.test(label)?'monthly':/연간(?:할일|목표|계획)/.test(label)?'yearly':base.destination;
    const section=/오늘(?:의)?할일|비축분|주간(?:할일|목표|계획)|월간(?:할일|목표|계획)|연간(?:할일|목표|계획)/.test(label);
    const next={level,destination,date:extractDate(b.text,now).date||(section?null:stack.length?base.date:null)};
    stack.push(next);headings.set(b.parentId,stack);contexts.set(b.id,next);continue;
   }
   const sectionContext=context(b.parentId);contexts.set(b.id,sectionContext);
   if(b.type==='child_page'||b.type==='child_database'||b.type==='table'||b.type==='table_row'||b.type==='callout'||b.type==='quote'||b.type==='column'||b.type==='column_list')continue;
   const children=(byParent.get(b.id)||[]).filter(c=>!taskTypes.has(c.type)&&!/^heading_/.test(c.type));
   const extra=children.map(c=>c.text).join(' ');
   const own=extractDate(b.text,now);const child=extractDate(extra,now);
   if(own.date)inherited.set(b.id,own.date);
   const isTask=taskTypes.has(b.type);
   if(!isTask)continue;
   // Only checklist and list items are synced; tables, callouts, and ordinary paragraphs are ignored.
   let title=String(b.text||'').replace(/^\s*[-*•]?\s*\[[ xX]\]\s*/,'').trim();
   if(own.match)title=title.replace(own.match,' ').replace(/(?:기한|마감|예정일)\s*[:：]?\s*(?=$|[)\]])/g,'').replace(/[()[\]]/g,' ').replace(/\s+/g,' ').trim();
   if(!title)continue;
   let parent=blocks.find(p=>p.id===b.parentId);let parentDate=null;
   while(parent){parentDate=inherited.get(parent.id);if(parentDate)break;parent=blocks.find(p=>p.id===parent.parentId);}
   const rawText=String(b.text||'');
   const normalizedText=rawText.replace(/네이버\s+블로그/g,'네이버블로그');
   const channel=['티스토리','네이버블로그','유튜브','인스타','클립','핀터레스트','쓰레드','틱톡','건강','운동','공부','업무'].find(c=>normalizedText.includes(c))||'기타';
   // Match the existing paste parser so already-imported plans can be linked.
   const memos=[];title=title.replace(/[([{]([^\])}]+)[\])}]/g,(_,memo)=>{memos.push(memo.trim());return ' ';}).replace(/\s+/g,' ').trim();
   if(channel!=='기타'&&sectionContext.destination!=='today')title=title.replace(/^네이버\s+블로그\s*/,'').replace(new RegExp('^'+channel+'\\s*'),'').trim();
   if(!title)title=String(b.text||'').trim();
   results.push({sourceId:b.id,sourceText:String(b.text||''),sourceType:b.type,sourceChecked:!!b.checked,title,channel,destination:sectionContext.destination,targetDate:own.date||child.date||parentDate||sectionContext.date||null,memo:[...memos,extra.trim()].filter(Boolean).join(' / '),completed:b.type==='to_do'?!!b.checked:/^\s*[-*•]?\s*\[[xX]\]/.test(b.text||''),sourceEditedAt:b.editedAt||null});
  }
  return results;
 }
 function mergePlans(local,remote,pageId,now=Date.now()){
  const plans=local.map(p=>({...p}));let added=0,updated=0,linked=0;
  for(const item of remote){
   let plan=plans.find(p=>p.notionPageId===pageId&&p.notionBlockId===item.sourceId);
   if(!plan){const candidates=plans.filter(p=>!p.notionBlockId&&p.title===item.title&&(p.targetDate||null)===(item.targetDate||null));if(candidates.length===1){plan=candidates[0];linked++;}}
   if(!plan){plan={id:'notion_'+item.sourceId.replace(/-/g,''),createdAt:now};plans.push(plan);added++;}else updated++;
   Object.assign(plan,{title:item.title,channel:item.channel,targetDate:item.targetDate,memo:item.memo,completed:item.completed,completedDate:item.completed?(plan.completedDate||new Date(now).toLocaleDateString('sv-SE')):null,notionPageId:pageId,notionBlockId:item.sourceId,notionEditedAt:item.sourceEditedAt,notionText:item.sourceText,notionType:item.sourceType,notionChecked:item.sourceChecked,notionMissing:false});
  }
  const ids=new Set(remote.map(r=>r.sourceId));
  const cleaned=plans.filter(p=>{
   if(!p.notionBlockId)return true;
   if(p.notionPageId!==pageId)return false;
   return ids.has(p.notionBlockId);
  });
  return {plans:cleaned,added,updated,linked,missing:0};
 }

 function mergeSections(state,remote,pageId,today,now=Date.now()){
  const days=Object.fromEntries(Object.entries(state.days||{}).map(([date,day])=>[date,{...day,quests:(day.quests||[]).map(q=>({...q}))}]));
  let buffers=(state.bufferPlans||[]).map(p=>({...p}));
  const daily=remote.filter(r=>r.destination==='today'),buffer=remote.filter(r=>r.destination==='buffer');
  const weekly=remote.filter(r=>r.destination==='weekly'),monthly=remote.filter(r=>r.destination==='monthly'),yearly=remote.filter(r=>r.destination==='yearly');
  const dailyIds=new Set(daily.map(r=>r.sourceId)),bufferIds=new Set(buffer.map(r=>r.sourceId));
  let added=0,updated=0,moved=0;
  for(const item of daily){
   let entry;
   for(const [date,day] of Object.entries(days)){const q=day.quests.find(q=>q.notionPageId===pageId&&q.notionBlockId===item.sourceId);if(q){entry={date,q};break;}}
   const oldBuffer=buffers.find(p=>p.notionPageId===pageId&&p.notionBlockId===item.sourceId);
   const date=item.targetDate||(entry&&entry.date)||today;
   if(!days[date])days[date]={quests:[]};
   let q=entry&&entry.q;
   if(!q){q={id:'notion_task_'+item.sourceId.replace(/-/g,''),catId:(state.categories||[])[0]?.id||'must',difficulty:'medium',xp:0,xpAwarded:0,routineId:null,createdAt:oldBuffer?.createdAt||now};days[date].quests.push(q);added++;}
   else {updated++;if(entry.date!==date){days[entry.date].quests=days[entry.date].quests.filter(x=>x!==q);days[date].quests.push(q);moved++;}}
   Object.assign(q,{text:item.title,completed:item.completed,memo:item.memo,notionPageId:pageId,notionBlockId:item.sourceId,notionEditedAt:item.sourceEditedAt,notionText:item.sourceText,notionType:item.sourceType,notionChecked:item.sourceChecked,notionMissing:false});
   if(oldBuffer)moved++;
  }
  buffers=buffers.filter(p=>!(p.notionPageId===pageId&&dailyIds.has(p.notionBlockId)));
  for(const [date,day] of Object.entries(days)){
   day.quests=day.quests.filter(q=>{
    if(q.notionPageId===pageId&&bufferIds.has(q.notionBlockId)){moved++;return false;}
    if(q.notionBlockId&&(q.notionPageId!==pageId||!dailyIds.has(q.notionBlockId))){
     if(date<today&&q.completed){q.notionMissing=false;q.notionArchived=true;return true;}
     return false;
    }
    if(date<today&&q.completed&&q.notionMissing){q.notionMissing=false;q.notionArchived=true;}
    return true;
   });
  }
  const result=mergePlans(buffers,buffer,pageId,now);
  const missingTasks=Object.values(days).flatMap(d=>d.quests).filter(q=>q.notionPageId===pageId&&q.notionMissing).length;
  const fmtGoal=list=>list.map(x=>(x.completed?'☑ ':'☐ ')+x.title+(x.memo?' ('+x.memo+')':'')).join('\n');
  return {...result,days,added:added+result.added,updated:updated+result.updated,moved,missing:result.missing+missingTasks,todayCount:daily.length,bufferCount:buffer.length,weeklyText:weekly.length?fmtGoal(weekly):null,monthlyText:monthly.length?fmtGoal(monthly):null,yearlyText:yearly.length?fmtGoal(yearly):null};
 }
 function widgetSnapshot(state,today){
  const tasks=Object.entries(state.days||{}).filter(([day])=>day>=today).sort(([a],[b])=>a.localeCompare(b)).slice(0,8).map(([date,day])=>({date,tasks:(day.quests||[]).filter(q=>!q.completed&&!q.notionMissing).map(q=>({title:String(q.text||'').slice(0,240)}))}));
  return {version:1,updatedAt:Date.now(),days:tasks,routines:(state.routines||[]).map(r=>({title:String(r.text||'').slice(0,240)})),bufferPlans:(state.bufferPlans||[]).filter(p=>!p.completed&&!p.notionMissing&&validDate(p.targetDate)).map(p=>({title:String(p.title||'').slice(0,240),date:p.targetDate})),notionLastSync:state.notionLastSync||0};
 }
 return {validDate,extractDate,parseBlocks,mergePlans,mergeSections,widgetSnapshot};
});
