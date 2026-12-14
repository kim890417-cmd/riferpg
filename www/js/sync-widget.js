(function(){
 'use strict';
 let connected=false,pageId='',syncing=false,initialized=false,epoch=0,lastAttempt=0,widgetTimer,lastSyncError='';
 const core=window.GodsaengSync;
 function native(){return !!(window.Capacitor&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='android'&&window.Capacitor.nativePromise);}
 function call(method,args={}){return window.Capacitor.nativePromise('Godsaeng',method,args);}
 function message(text,error=false){const el=document.getElementById('notionSyncStatus');if(el){el.textContent=text;el.style.color=error?'#fda4af':'#a7f3d0';}}
 function status(){for(const box of document.querySelectorAll('[data-notion-create]')){box.disabled=!native()||!connected;box.title=connected?GodsaengI18n.text('노션에도 함께 등록'):GodsaengI18n.text('안드로이드 앱에서 노션을 먼저 연결하세요');}const auto=document.getElementById('notionBufferAutoCheck');if(auto)auto.checked=state.notionBufferAutoCheck!==false;const el=document.getElementById('notionConnectionSummary');if(el)el.textContent=connected?(state.notionLastSync?GodsaengI18n.text('최근 동기화 ')+new Date(state.notionLastSync).toLocaleString(GodsaengI18n.locale):GodsaengI18n.text('연결됨 · 첫 동기화 대기')):GodsaengI18n.text('노션을 연결하면 수정한 내용이 자동 반영됩니다.');}
 function parsePage(value){const input=String(value).trim();if(/^https?:\/\//.test(input)){let url;try{url=new URL(input);}catch(_){return null;}if(!/(^|\.)(notion\.so|notion\.site)$/.test(url.hostname))return null;value=url.pathname;}const m=String(value).match(/([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}|[a-f\d]{32})(?=\/|$)/i);if(!m)return null;const s=m[1].replace(/-/g,'').toLowerCase();return s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20);}
 function buildPomodoroWidgetSnapshot(){
  const tk=todayKey();
  const pomo=state.pomodoro||{};
  const studyRec=(state.studyLog&&state.studyLog[tk])?state.studyLog[tk]:{totalSec:0};
  const countToday=(state.days&&state.days[tk]&&typeof state.days[tk].pomodoroCount==='number')?state.days[tk].pomodoroCount:(pomo.completedCountToday||0);
  return {
   date:tk,
   subject:state.activeStudySubject||'공부',
   todayStudySeconds:Math.max(0,Math.floor(Number(studyRec.totalSec)||0)),
   completedCountToday:countToday,
   isRunning:!!pomo.isRunning,
   mode:pomo.mode||'focus',
   timeLeft:Math.max(0,Math.floor(Number(pomo.timeLeft)||1500)),
   updatedAt:Date.now()
  };
 }
 function publish(){if(!native())return;clearTimeout(widgetTimer);widgetTimer=setTimeout(()=>{call('updateWidget',{snapshot:core.widgetSnapshot(state,todayKey())}).catch(()=>{});call('updatePomodoroWidget',{snapshot:buildPomodoroWidgetSnapshot()}).catch(()=>{});},180);}
 window.openNotionSync=async function(){
  document.getElementById('notionSyncModal').classList.add('show');
  pendingStatus();document.getElementById('notionSyncPage').value=pageId;
  document.getElementById('notionSyncToken').value='';
  document.getElementById('notionSyncSave').disabled=!native();
  document.getElementById('notionSyncNow').disabled=!native()||!connected;
  message(native()?GodsaengI18n.text('노션 페이지의 연결 메뉴에서 이 연결을 허용한 뒤 입력해주세요.'):GodsaengI18n.text('노션 자동 동기화는 설치된 안드로이드 앱에서 연결할 수 있어요. 브라우저에서는 기존 붙여넣기 가져오기를 이용해주세요.'));
 };
 window.closeNotionSync=function(){document.getElementById('notionSyncModal').classList.remove('show');document.getElementById('notionSyncToken').value='';};
 window.saveNotionConnection=async function(){
  if(!native())return;const id=parsePage(document.getElementById('notionSyncPage').value);if(!id){message(GodsaengI18n.text('올바른 노션 페이지 주소를 입력해주세요.'),true);return;}
  if((state.notionOutbox||[]).length){message(GodsaengI18n.text('전송 대기 변경을 먼저 보내거나 취소해주세요.'),true);return;}
  const token=document.getElementById('notionSyncToken').value.trim();epoch++;
  const button=document.getElementById('notionSyncSave');button.disabled=true;
  const oldPageId=pageId;
  try{await call('saveConfig',{pageId:id,token});if(oldPageId&&oldPageId!==id){state.bufferPlans=(state.bufferPlans||[]).filter(p=>p.notionPageId!==oldPageId);for(const [d,day] of Object.entries(state.days||{})){day.quests=(day.quests||[]).filter(q=>!(q.notionPageId===oldPageId&&!(d<todayKey()&&q.completed)));}saveState();}connected=true;pageId=id;document.getElementById('notionSyncToken').value='';status();document.getElementById('notionSyncNow').disabled=false;await window.syncNotion(false);}
  catch(e){message(e.message||GodsaengI18n.text('연결하지 못했습니다.'),true);}finally{button.disabled=false;}
 };
 window.disconnectNotion=async function(){
  if(!native())return;if((state.notionOutbox||[]).length){message(GodsaengI18n.text('전송 대기 변경을 먼저 보내거나 취소해주세요.'),true);return;}if(!confirm(GodsaengI18n.text('노션 연결을 해제할까요? 가져온 항목은 남아 있고, 앱에서 수정할 수 있게 됩니다.')))return;
  epoch++;try{await call('disconnect');for(const p of [...(state.bufferPlans||[]),...Object.values(state.days||{}).flatMap(d=>d.quests||[])]){delete p.notionBlockId;delete p.notionPageId;delete p.notionMissing;}connected=false;pageId='';state.notionLastSync=0;saveState();renderBufferPipeline();renderQuests();renderProgress();status();message(GodsaengI18n.text('연결을 해제했습니다.'));document.getElementById('notionSyncNow').disabled=true;}catch(e){message(e.message||GodsaengI18n.text('연결 해제 실패'),true);}
 };
 window.syncNotion=async function(silent=false){
  if(!native()){if(!silent)window.openNotionSync();return;}
  if(!connected){if(!silent)window.openNotionSync();return;}
  if(syncing)return;syncing=true;lastAttempt=Date.now();const current=epoch;message(GodsaengI18n.text('노션 페이지를 읽고 있습니다…'));
  document.querySelectorAll('[data-notion-sync]').forEach(b=>b.disabled=true);
  try{
   lastSyncError='';await flushWrites();const response=await call('readPage',{date:todayKey()});if(current!==epoch||response.pageId!==pageId)return;
   let remote=core.parseBlocks(response.blocks||[]);if(state.notionBufferAutoCheck!==false){const changes=remote.filter(r=>r.destination==='buffer'&&r.sourceType==='to_do'&&core.validDate(r.targetDate)&&r.completed!==(r.targetDate>todayKey()));for(const r of changes){(state.notionOutbox||(state.notionOutbox=[])).push({operationId:'auto_'+Date.now().toString(36)+'_'+r.sourceId,pageId,blockId:r.sourceId,expectedText:r.sourceText,expectedChecked:r.sourceChecked,checked:r.targetDate>todayKey()});}if(changes.length){saveState();pendingStatus();await flushWrites();const refreshed=await call('readPage',{date:todayKey()});if(current!==epoch||refreshed.pageId!==pageId)return;remote=core.parseBlocks(refreshed.blocks||[]);}}const result=core.mergeSections(state,remote,pageId,todayKey());
   state.days=result.days;state.bufferPlans=result.plans;
   if(result.weeklyText!==null){const wk=typeof getWeekKey==='function'?getWeekKey(new Date()):todayKey();state.weeklyGoals=state.weeklyGoals||{};state.weeklyGoals[wk]=result.weeklyText;state.weeklyGoal=result.weeklyText;}
   if(result.monthlyText!==null){const mk=todayKey().slice(0,7);state.monthlyGoals=state.monthlyGoals||{};state.monthlyGoals[mk]=result.monthlyText;state.monthlyGoal=result.monthlyText;}
   if(result.yearlyText!==null){const yk=todayKey().slice(0,4);state.yearlyGoals=state.yearlyGoals||{};state.yearlyGoals[yk]=result.yearlyText;state.yearlyGoal=result.yearlyText;}
   if(typeof loadGoalInputs==='function')loadGoalInputs();if(typeof renderPlanBoard==='function'&&document.getElementById('planBoardModal')?.classList.contains('show'))renderPlanBoard();
   renderQuests();renderProgress();state.notionLastSync=Date.now();saveState();renderBufferPipeline();checkMorningBufferAlert();status();
   const journalNote=response.journalWarning?GodsaengI18n.text(' · 날짜 제목: ')+response.journalWarning:'';const note=result.missing?`${GodsaengI18n.text(" · 원문에서 찾지 못한 ")}${result.missing}${GodsaengI18n.text("건은 보존됨")}`:'';
   message(`${GodsaengI18n.text("오늘 할 일 ")}${result.todayCount}${GodsaengI18n.text("건 · 비축분 ")}${result.bufferCount}${GodsaengI18n.text("건 · ")}${result.added}${GodsaengI18n.text("건 추가 · ")}${result.updated}${GodsaengI18n.text("건 갱신")}${result.linked?`${GodsaengI18n.text(" · 기존 ")}${result.linked}${GodsaengI18n.text("건 연결")}`:''}${note}${journalNote}`);
   if(!silent)showToast(GodsaengI18n.text('노션 동기화 완료 · ')+remote.length+GodsaengI18n.text('건'),'#10b981');
  }catch(e){lastSyncError=e.message||GodsaengI18n.text('네트워크를 확인해주세요.');const text=lastSyncError+GodsaengI18n.text(' 기존 목록은 유지됩니다.');message(text,true);if(!silent)showToast(text,'#f87171');}
  finally{syncing=false;document.querySelectorAll('[data-notion-sync]').forEach(b=>b.disabled=false);const now=document.getElementById('notionSyncNow');if(now)now.disabled=!connected;}
 };
 window.openNotionSource=function(id){const item=[...(state.bufferPlans||[]),...Object.values(state.days||{}).flatMap(d=>d.quests||[])].find(p=>p.id===id);if(!item||!item.notionPageId)return;if(native())call('openNotion',{pageId:item.notionPageId,blockId:item.notionBlockId}).catch(e=>showToast(e.message||GodsaengI18n.text('노션을 열지 못했습니다.'),'#f87171'));else window.open('https://www.notion.so/'+item.notionPageId.replace(/-/g,'')+'#'+item.notionBlockId.replace(/-/g,''),'_blank','noopener');};
 function findLinked(id){return [...(state.bufferPlans||[]),...Object.values(state.days||{}).flatMap(d=>d.quests||[])].find(p=>p.id===id&&p.notionBlockId);}
 function pendingStatus(){const el=document.getElementById('notionPending');if(el){const n=(state.notionOutbox||[]).length;el.style.display=n?'block':'none';document.getElementById('notionPendingCount').textContent=n;document.getElementById('notionPendingDraft').textContent=(state.notionOutbox||[]).map(op=>op.text!==undefined?op.text:op.checked?GodsaengI18n.text('완료 체크 전송 대기'):GodsaengI18n.text('완료 해제 전송 대기')).join('\n');}}
 async function flushWrites(){
  while((state.notionOutbox||[]).length){const op=state.notionOutbox[0];if(op.pageId!==pageId)throw new Error(GodsaengI18n.text('다른 페이지의 전송 대기 변경이 있습니다. 연결을 확인해주세요.'));if(op.kind==='create'){const result=await call('createBlock',op);if(!result.blockId)throw new Error(GodsaengI18n.text('노션 생성 결과를 확인할 수 없습니다.'));const item=allItems().find(x=>x.id===op.localId);if(item){Object.assign(item,{notionPageId:op.pageId,notionBlockId:result.blockId,notionType:'to_do',notionText:op.text,notionChecked:!!op.checked,notionMissing:false});delete item.notionCreatePending;}}else await call('writeBlock',op);state.notionOutbox=state.notionOutbox.filter(x=>x.operationId!==op.operationId);saveState();pendingStatus();}
 }
 window.cancelNotionPending=function(){if(!confirm(GodsaengI18n.text('아직 전송하지 못한 변경을 취소하고 노션 원문을 다시 가져올까요?')))return;if(syncing){showToast(GodsaengI18n.text('동기화가 끝난 뒤 취소해주세요.'),'#fbbf24');return;}for(const op of state.notionOutbox||[])if(op.kind==='create'){const item=allItems().find(x=>x.id===op.localId);if(item){delete item.notionCreatePending;if(op.destination==='today')item.xp=XP_MAP[item.difficulty]||30;}}state.notionOutbox=[];saveState();pendingStatus();window.syncNotion(false);};
 window.queueNotionWrite=async function(id,changes){
  const item=findLinked(id);if(!item||!connected||!native()){showToast(GodsaengI18n.text('안드로이드 앱에서 노션 연결을 확인해주세요.'),'#fbbf24');return;}
  if(syncing){showToast(GodsaengI18n.text('동기화가 끝난 뒤 다시 수정해주세요.'),'#fbbf24');return;}
  if(typeof item.notionText!=='string'){await window.syncNotion(false);showToast(GodsaengI18n.text('원문을 갱신했습니다. 다시 수정해주세요.'),'#fbbf24');return;}
  if((state.notionOutbox||[]).some(op=>op.blockId===item.notionBlockId)){window.openNotionSync();message(GodsaengI18n.text('이 항목은 전송 대기 중입니다. 재시도하거나 대기 변경을 취소해주세요.'),true);return;}
  const op={operationId:Date.now().toString(36)+Math.random().toString(36).slice(2),pageId:item.notionPageId,blockId:item.notionBlockId,expectedText:item.notionText,expectedChecked:!!item.notionChecked,...changes};
  (state.notionOutbox||(state.notionOutbox=[])).push(op);saveState();pendingStatus();await window.syncNotion(false);
  if((state.notionOutbox||[]).some(x=>x.operationId===op.operationId)){window.openNotionSync();message(lastSyncError+GodsaengI18n.text(' 변경은 기기에 보관했습니다. 권한·네트워크를 확인해 재시도하거나 대기 변경을 취소해주세요.'),true);}
 };
 window.guardNotionEdit=function(id,action='edit'){
  const pending=allItems().find(x=>x.id===id&&x.notionCreatePending);if(pending){window.openNotionSync();message(GodsaengI18n.text('노션에 추가할 항목이 전송 대기 중입니다. 지금 동기화로 재시도하거나 대기 변경을 취소해주세요.'),true);return true;}const item=findLinked(id);if(!item)return false;
  if(action==='toggle'||action==='complete'||action==='reopen'){
   if(!item.notionType){window.syncNotion(false);showToast(GodsaengI18n.text('원문을 갱신한 뒤 다시 체크해주세요.'),'#fbbf24');return true;}
   if(item.notionType!=='to_do'){showToast(GodsaengI18n.text('노션에서 이 항목을 할 일 목록 블록으로 바꾸면 체크할 수 있어요.'),'#fbbf24');return true;}
   window.queueNotionWrite(id,{checked:action==='complete'?true:action==='reopen'?false:!item.completed});return true;
  }
  if(action==='delete'||action==='skip'){if(connected&&native()&&item.notionBlockId&&!item.notionMissing){call('deleteBlock',{blockId:item.notionBlockId}).catch(()=>{});}return false;}
  document.getElementById('notionEditId').value=id;document.getElementById('notionEditText').value=item.notionText||item.text||item.title||'';document.getElementById('notionEditModal').classList.add('show');return true;
 };
 window.saveNotionEdit=function(){const id=document.getElementById('notionEditId').value,text=document.getElementById('notionEditText').value.trim();if(!text||text.length>2000){showToast(GodsaengI18n.text('내용을 1~2,000자로 입력해주세요.'),'#fbbf24');return;}document.getElementById('notionEditModal').classList.remove('show');window.queueNotionWrite(id,{text});};
 function allItems(){return [...(state.bufferPlans||[]),...Object.values(state.days||{}).flatMap(d=>d.quests||[])];}
 window.setNotionBufferAutoCheck=function(enabled){state.notionBufferAutoCheck=!!enabled;saveState();window.syncNotion(false);renderBufferPipeline();};
 window.applyBufferDateChecks=function(){if(state.notionBufferAutoCheck===false){for(const p of state.bufferPlans||[])delete p.notionDateAuto;return;}for(const p of state.bufferPlans||[]){if(!core.validDate(p.targetDate)||p.notionMissing||p.notionCreatePending)continue;if(!p.notionBlockId){p.completed=p.targetDate>todayKey();p.completedDate=p.completed?todayKey():null;}p.notionDateAuto=p.completed&&p.targetDate>todayKey();}};
 window.createNotionItem=function(data){
  if(!native()||!connected){window.openNotionSync();showToast(GodsaengI18n.text('노션을 먼저 연결해주세요.'),'#fbbf24');return false;}
  if(syncing){showToast(GodsaengI18n.text('동기화가 끝난 뒤 등록해주세요.'),'#fbbf24');return false;}
  const destination=data.destination,date=data.date||todayKey();
  const text=destination==='today'?data.text+' '+date:[data.channel||GodsaengI18n.text('기타'),data.text,date,data.memo?'('+data.memo+')':''].filter(Boolean).join(' ');
  if(text.length>2000){showToast(GodsaengI18n.text('내용을 날짜 포함 2,000자 이내로 줄여주세요.'),'#fbbf24');return false;}
  const id=uid(),operationId='create_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
  const item={id,completed:false,createdAt:Date.now(),notionCreatePending:true};
  if(destination==='today'){Object.assign(item,{text:data.text,catId:data.catId,difficulty:data.difficulty,xp:0,xpAwarded:0,routineId:null});getDay(date).quests.unshift(item);}
  else{Object.assign(item,{title:data.text,channel:data.channel,targetDate:date,memo:data.memo||'',completedDate:null});(state.bufferPlans||(state.bufferPlans=[])).push(item);}
  (state.notionOutbox||(state.notionOutbox=[])).push({kind:'create',operationId,pageId,localId:id,destination,date,text,checked:destination==='buffer'&&state.notionBufferAutoCheck!==false&&date>todayKey()});
  saveState();pendingStatus();renderQuests();renderProgress();renderBufferPipeline();showToast(GodsaengI18n.text('노션에도 추가하고 있습니다.'),'#6ee7b7');
  window.syncNotion(false).then(()=>{if(item.notionCreatePending){window.openNotionSync();message(lastSyncError+GodsaengI18n.text(' 등록 내용은 전송 대기에 보관했습니다.'),true);}});return true;
 };
 window.showWidgetSetup=async function(){
  document.getElementById('widgetSetupModal').classList.add('show');
  const el=document.getElementById('widgetSetupStatus');el.textContent=native()?GodsaengI18n.text('아래 버튼을 눌러 홈 화면에 추가하세요. 위젯 항목을 누르면 앱에서 해당 목록을 엽니다.'):GodsaengI18n.text('홈 화면 위젯은 설치된 안드로이드 앱에서 사용할 수 있어요.');
  document.getElementById('widgetAddButton').disabled=!native();
  // Preview uses the same real snapshot and deadline rules as the native widget.
  const snap=core.widgetSnapshot(state,todayKey());const day=snap.days.find(d=>d.date===todayKey());
  const tasks=(day?day.tasks:[]).slice(0,2);const due=snap.bufferPlans.map(p=>({...p,d:Math.round((new Date(p.date+'T00:00:00Z')-new Date(todayKey()+'T00:00:00Z'))/86400000)})).filter(p=>p.d<=3).sort((a,b)=>a.date.localeCompare(b.date));
  document.getElementById('widgetPreviewTasks').innerHTML=tasks.length?tasks.map(p=>'<div>□ '+esc(p.title)+'</div>').join(''):GodsaengI18n.text('오늘 남은 할 일이 없어요');
  document.getElementById('widgetPreviewDue').innerHTML=due.length?due.slice(0,2).map(p=>'<div style="display:flex;justify-content:space-between;gap:8px"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(p.title)+'</span><b style="white-space:nowrap;color:'+(p.d<=0?'#fda4af':'#fcd34d')+'">'+(p.d<0?GodsaengI18n.text('초과 ')+(-p.d)+GodsaengI18n.text('일'):p.d===0?GodsaengI18n.text('오늘 마감'):'D-'+p.d)+'</b></div>').join(''):GodsaengI18n.text('D-3 이내 비축분이 없어요');
 };
 window.addHomeWidget=async function(){if(!native())return;try{publish();const result=await call('requestWidget');document.getElementById('widgetSetupStatus').textContent=result.supported?GodsaengI18n.text('홈 화면 추가 확인창에서 추가를 눌러주세요.'):GodsaengI18n.text('홈 화면을 길게 누른 뒤 위젯 → 갓생투두를 선택해주세요.');}catch(e){document.getElementById('widgetSetupStatus').textContent=e.message||GodsaengI18n.text('홈 화면의 위젯 메뉴에서 갓생투두를 찾아주세요.');}};
 window.addPomodoroHomeWidget=async function(){if(!native()){showToast('홈 화면 위젯은 설치된 안드로이드 앱에서 추가할 수 있어요.','#fbbf24');return;}try{publish();const result=await call('requestPomodoroWidget');const msg=result.supported?'홈 화면 추가 확인창에서 [추가]를 눌러주세요!':'홈 화면을 길게 누른 뒤 위젯 → [갓생투두 · 뽀모도로 & 공부시간]을 선택해주세요.';const el=document.getElementById('widgetSetupStatus');if(el)el.textContent=msg;showToast(msg,'#10b981');}catch(e){showToast(e.message||'홈 화면의 위젯 메뉴에서 갓생투두 뽀모도로 위젯을 찾아주세요.','#fbbf24');}};
 window.closeWidgetSetup=function(){document.getElementById('widgetSetupModal').classList.remove('show');};
 let knownToday=todayKey();
 function rollover(){const next=todayKey();if(next===knownToday)return;const previous=knownToday;knownToday=next;if(viewDate===previous){viewDate=next;ensureRoutines(next);renderDateNav();renderQuests();renderProgress();}renderBufferPipeline();saveState();lastAttempt=0;}
 window.showDailyJournal=function(){
  const entries=Object.entries(state.days||{}).filter(([date,day])=>date<=todayKey()&&(day.quests||[]).length).sort(([a],[b])=>b.localeCompare(a));
  document.getElementById('dailyJournalList').innerHTML=entries.length?entries.map(([date,day])=>{const quests=day.quests.filter(q=>!q.notionMissing);return '<article style="padding:12px;margin:10px 0;border:1px solid #334155;border-radius:12px"><button class="text-emerald-300" onclick="openJournalDay(\''+date+'\')">'+esc(date)+GodsaengI18n.text(' · 할 일 기록</button><div class="text-xs text-slate-400">완료 ')+quests.filter(q=>q.completed).length+' / '+quests.length+'</div>'+quests.map(q=>'<div class="text-sm" style="margin-top:6px">'+(q.completed?'☑ ':'☐ ')+esc(q.text||'')+'</div>').join('')+'</article>';}).join(''):GodsaengI18n.text('<p class="text-sm text-slate-400">아직 저장된 할 일 기록이 없어요.</p>');
  document.getElementById('dailyJournalModal').classList.add('show');
 };
 window.openJournalDay=function(date){document.getElementById('dailyJournalModal').classList.remove('show');setViewDate(date);};
 async function resume(){
  if(!initialized)return;
  rollover();publish();if(!native())return;
  try{const result=await call('consumeTarget');if(result.target){dismissSplash();if(result.target==='buffer')scrollToBufferPipeline();else if(result.target==='pomodoro'){if(typeof openPomodoroModal==='function')openPomodoroModal();}else if(result.target==='pomodoro_toggle'){if(typeof openPomodoroModal==='function')openPomodoroModal();if(typeof togglePomodoroTimer==='function')togglePomodoroTimer();}else document.getElementById('questList')?.scrollIntoView({behavior:'smooth',block:'center'});}}catch(_){}
  if(connected&&Date.now()-lastAttempt>30000)window.syncNotion(true);
 }
 const originalSave=saveState;saveState=function(){originalSave();publish();};
 document.addEventListener('DOMContentLoaded',async()=>{
  if(native())try{const config=await call('getConfig');connected=!!config.configured;pageId=config.pageId||'';}catch(_){message(GodsaengI18n.text('앱 업데이트 후 다시 연결해주세요.'),true);}
  initialized=true;pendingStatus();status();resume();
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume();});
 window.addEventListener('focus',()=>{if(!document.hidden)resume();});
 window.addEventListener('godsaengResume',resume);
 setInterval(()=>{if(!document.hidden)rollover();if(!document.hidden&&connected&&Date.now()-lastAttempt>=300000)window.syncNotion(true);},60000);
 window.GodsaengSyncUI={parsePage,publish,resume};
})();
