(() => {
  const key = 'godsaeng-journal-preview-v1';
  const add = (parent, tag, label) => {
    const element = document.createElement(tag);
    if (label) element.textContent = label;
    parent.append(element);
    return element;
  };
  const pomodoro = document.getElementById('pomoQuickBadge')?.closest('.card');
  if (!pomodoro) return;
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.className = 'journal-launch';
  add(launch, 'span', '📔').className = 'journal-launch-icon';
  const launchCopy = add(launch, 'span');
  launchCopy.className = 'journal-launch-copy';
  add(launchCopy, 'strong', '일기');
  const launchStatus = add(launchCopy, 'small');
  const launchArrow = add(launch, 'span', '›');
  launchArrow.className = 'journal-launch-arrow';
  launchArrow.setAttribute('aria-hidden', 'true');
  pomodoro.after(launch);

  const dialog = add(document.body, 'dialog');
  dialog.className = 'journal-dialog';
  dialog.setAttribute('aria-labelledby', 'journalPreviewTitle');
  add(dialog, 'style', `
    .journal-launch{display:flex;align-items:center;gap:9px;width:100%;min-height:44px;margin:0 0 12px;padding:8px 12px;text-align:left;color:#6ee7b7;font-size:11px;border:1px solid #326657;border-radius:14px;background:linear-gradient(110deg,#15352e,#15222c)}
    .journal-launch-icon{flex:none;font-size:16px;line-height:1}
    .journal-launch-copy{display:grid;gap:2px;flex:1;min-width:0;line-height:1.25}
    .journal-launch-copy small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#a1b3bd;font-size:10px}
    .journal-launch-arrow{flex:none;color:#a7f3d0;font-size:16px;line-height:1}
    .journal-dialog{width:min(92%,420px);max-height:85vh;overflow:auto;margin:auto;padding:22px;border:1px solid #3a6659;border-radius:22px;background:linear-gradient(155deg,#1a302c,#101c27 52%);color:#e9f7ef;box-shadow:0 18px 60px #0008}
    .journal-dialog::backdrop{background:#020617bb}
    .journal-dialog [hidden]{display:none!important}
    .journal-dialog h2{font-size:1.45rem;font-weight:800}
    .journal-launch,.journal-dialog,.journal-dialog button,.journal-dialog textarea{font-family:inherit;letter-spacing:inherit}
    .journal-task{display:flex;align-items:flex-start;gap:9px;padding:8px 0;font-size:.85rem;overflow-wrap:anywhere}
    .journal-task input{accent-color:#34d399;margin-top:4px}
    .journal-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid #304c49}
    .journal-footer button{min-height:42px;margin:0;padding-inline:16px;font-weight:700}
    .journal-footer .journal-close{background:#233442;color:#e2e8f0}
    .journal-dialog textarea{min-height:128px;border:1px solid #3a5a54;line-height:1.65}
    .journal-dialog details{margin-top:10px;border:1px solid #304c49;border-radius:12px;padding:9px 11px;background:#111f29}
    .journal-dialog summary{cursor:pointer;color:#c7ecd9}
    .journal-dialog button:focus-visible,.journal-launch:focus-visible,.journal-dialog textarea:focus-visible{outline:2px solid #86efac;outline-offset:2px}
    .journal-day{min-height:36px;border-radius:8px;background:#1e323b;color:#dbeee6;font-size:12px}
    .journal-day.has-entry{background:#265645;color:#ecfdf5;font-weight:700}
    .journal-day:disabled{opacity:.32}
  `);
  add(dialog, 'h2', '일기').id = 'journalPreviewTitle';
  const headingDate = add(dialog, 'p');
  headingDate.style.cssText = 'color:#a7f3d0;font-weight:700;margin:6px 0';
  const tasks = add(dialog, 'details');
  const taskHeading = add(tasks, 'summary');
  const taskList = add(tasks, 'ul');
  const label = add(dialog, 'label', '오늘은 어떤 하루였나요?');
  label.className = 'block mt-3';
  const body = add(label, 'textarea');
  body.rows = 5;
  body.maxLength = 5000;
  body.placeholder = '한 줄부터 편하게 남겨보세요.';
  body.className = 'block w-full my-2 p-3 rounded-lg bg-slate-800 text-white';
  const button = (parent, name) => {
    const item = add(parent, 'button', name);
    item.type = 'button';
    item.className = 'px-3 py-2 rounded-lg bg-emerald-800 text-white mr-2 mb-2';
    return item;
  };
  const status = add(dialog, 'p');
  status.setAttribute('role', 'status');
  const reading = add(dialog, 'section');
  reading.style.cssText = 'margin:12px 0;padding:12px;border-radius:10px;background:#1e303c';
  add(reading, 'h3', '저장한 일기').style.fontWeight = '700';
  const savedText = add(reading, 'p');
  savedText.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;margin-top:6px';
  const calendar = add(dialog, 'details');
  add(calendar, 'summary', '📅 일기 달력').className = 'font-bold';
  const history = add(calendar, 'div');
  const footer = add(dialog, 'footer');
  footer.className = 'journal-footer';
  const close = button(footer, '닫기');
  close.classList.add('journal-close');
  const edit = button(footer, '수정');
  const save = button(footer, '저장');
  let records = {};
  function refreshLaunchStatus() {
    let todayText = '';
    try {
      todayText = JSON.parse(localStorage.getItem(key) || '{}')?.[todayKey()]?.text || '';
    } catch {}
    launchStatus.textContent = todayText
      ? '오늘 기록 완료 · ' + todayText.replace(/\s+/g, ' ')
      : '오늘 하루를 한 줄로 남겨보세요';
  }
  refreshLaunchStatus();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshLaunchStatus();
  });
  let selected;
  let month;
  let snapshot = [];
  let initialTasks = [];
  const dirty = () => body.value !== (records[selected]?.text || '') ||
    JSON.stringify(snapshot) !== JSON.stringify(initialTasks);
  const canLeave = () => !dirty() || confirm('저장하지 않은 글을 닫을까요?');

  function select(day) {
    selected = day;
    const chosen = parseKey(day);
    month = new Date(chosen.getFullYear(), chosen.getMonth(), 1);
    headingDate.textContent = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full' }).format(parseKey(day));
    reading.hidden = !records[day];
    savedText.textContent = records[day]?.text || '';
    label.hidden = save.hidden = Boolean(records[day]);
    edit.hidden = !records[day];
    label.firstChild.textContent = day === todayKey() ? '오늘은 어떤 하루였나요?' : '그날은 어떤 하루였나요?';
    body.value = records[day]?.text || '';
    initialTasks = records[day]?.tasks ?? [...new Set((state.days[day]?.quests ?? [])
      .filter(q => q.completed).map(q => q.text))];
    snapshot = [...initialTasks];
    renderTasks(!records[day]);
    status.textContent = '';
    renderHistory();
  }

  function renderTasks(editing) {
    taskHeading.textContent = '일기에 담은 할 일 ' + snapshot.length + '개';
    tasks.open = editing;
    taskList.replaceChildren();
    const quests = (state.days[selected]?.quests ?? []).filter(q => !q.notionMissing || q.completed);
    const names = editing ? [...new Set([...quests.map(q => q.text), ...snapshot])] : snapshot;
    if (!names.length) add(taskList, 'li', '이 날짜에 담을 할 일이 없어요.');
    for (const name of names) {
      const row = add(taskList, 'li');
      if (!editing) {
        row.textContent = name;
        continue;
      }
      const option = add(row, 'label');
      option.className = 'journal-task';
      const check = add(option, 'input');
      check.type = 'checkbox';
      check.checked = snapshot.includes(name);
      const quest = quests.find(q => q.text === name);
      add(option, 'span', (quest?.catId === 'must' ? '⭐ ' : '') + name);
      check.onchange = () => {
        snapshot = check.checked ? [...snapshot, name] : snapshot.filter(item => item !== name);
        taskHeading.textContent = '일기에 담은 할 일 ' + snapshot.length + '개';
      };
    }
  }

  function renderHistory() {
    history.replaceChildren();
    const nav = add(history, 'div');
    nav.className = 'flex items-center justify-between mt-3';
    button(nav, '‹').onclick = () => shiftMonth(-1);
    add(nav, 'strong', month.getFullYear() + '년 ' + (month.getMonth() + 1) + '월');
    const next = button(nav, '›');
    next.disabled = dateKey(month).slice(0, 7) >= todayKey().slice(0, 7);
    next.onclick = () => shiftMonth(1);
    const grid = add(history, 'div');
    grid.className = 'grid grid-cols-7 gap-1 text-center';
    for (const weekday of '일월화수목금토') add(grid, 'span', weekday);
    for (let i = 0; i < month.getDay(); i++) add(grid, 'span');
    const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    for (let number = 1; number <= length; number++) {
      const day = dateKey(new Date(month.getFullYear(), month.getMonth(), number));
      const cell = button(grid, String(number) + (records[day] ? ' •' : ''));
      cell.className = records[day] ? 'journal-day has-entry' : 'journal-day';
      cell.disabled = day > todayKey();
      cell.setAttribute('aria-label', day + (records[day] ? ' 저장한 일기 있음' : ''));
      cell.setAttribute('aria-pressed', String(day === selected));
      if (day === selected) cell.style.outline = '1px solid #6ee7b7';
      cell.onclick = () => { if (day !== selected && canLeave()) select(day); };
    }
  }

  function shiftMonth(offset) {
    month = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    renderHistory();
  }

  launch.onclick = () => {
    try {
      records = JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      records = {};
    }
    select(todayKey());
    calendar.open = false;
    dialog.showModal();
  };
  edit.onclick = () => {
    reading.hidden = edit.hidden = true;
    label.hidden = save.hidden = false;
    renderTasks(true);
    body.focus();
  };
  save.onclick = () => {
    const text = body.value.trim();
    if (!text) {
      status.textContent = '일기를 한 줄 이상 써 주세요.';
      return;
    }
    const next = { ...records, [selected]: { text, tasks: snapshot } };
    try {
      localStorage.setItem(key, JSON.stringify(next));
      records = next;
      refreshLaunchStatus();
      select(selected);
      status.textContent = '일기를 저장했어요.';
    } catch {
      status.textContent = '이 브라우저에서 저장할 수 없어요. 글은 입력창에 남아 있어요.';
    }
  };
  close.onclick = () => { if (canLeave()) dialog.close(); };
  dialog.addEventListener('cancel', event => { if (!canLeave()) event.preventDefault(); });
})();
