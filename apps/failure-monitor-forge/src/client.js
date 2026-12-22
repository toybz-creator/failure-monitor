import {invoke,view} from '@forge/bridge';
const el = selector=>document.querySelector(selector);
const call = (action,data={})=>invoke('connections',{action,...data});
const status = message=>el('#status').textContent=message;
const hide = ()=>{ el('textarea').value=''; el('#secret').hidden=true; };
el('#hide').onclick=hide;
el('#test').onclick=()=>run(async()=>{
  const button=el('#test');
  if(button.textContent!=='Confirm test issue'){
    button.textContent='Confirm test issue';
    status('This sends a synthetic failure and may create a real Jira issue.');
    return;
  }
  button.disabled=true;
  try {
    const result=await call('test',{key:el('textarea').value});
    status(result.issueKey ? 'Report delivered · '+result.issueKey+' · '+result.status : 'Delivery failed · '+result.status);
  } finally {
    button.disabled=false;
    button.textContent='Send test report to Jira';
  }
});
async function run(task) {
  try { await task(); } catch { status('Could not complete this action. Check project admin permissions and connection settings, then refresh.'); }
}
async function load() {
  const {types,project,keys}=await call('list');
  status('Project '+project+' · Use this key as JIRA_PROJECT_KEY.');
  el('#type').replaceChildren(...types.map(t=>new Option(t.name,t.name)));
  function statuses() {
    const type=types.find(t=>t.name===el('#type').value);
    el('#fixed').replaceChildren(...(type?.statuses||[]).map(s=>{
      const label=document.createElement('label'), box=document.createElement('input');
      box.type='checkbox'; box.value=s.id; box.checked=s.statusCategory?.key==='done';
      label.append(box,' '+s.name); return label;
    }));
  }
  el('#type').onchange=statuses; statuses();
  el('form').hidden=false;
  el('#keys').replaceChildren(...keys.map(key=>{
    const row=document.createElement('article'), button=document.createElement('button');
    row.append([key.service,key.issueType,key.ai?'AI on':'AI off',key.created,key.id.slice(-6),key.health||'No reports yet'].join(' · '));
    button.textContent='Revoke';
    button.onclick=()=>run(async()=>{
      if(button.textContent==='Revoke'){button.textContent='Confirm revocation';return;}
      await call('revoke',{id:key.id}); hide(); row.remove(); status('Connection revoked.');
    });
    row.append(button); return row;
  }));
}
el('form').onsubmit=event=>{
  event.preventDefault();
  const fixed=Array.from(document.querySelectorAll('#fixed input:checked'),b=>b.value);
  if(!fixed.length) return status('Choose a fixed status.');
  event.submitter.disabled=true;
  run(async()=>{
    hide();
    const result=await call('create',{service:el('#service').value.trim(),issueType:el('#type').value,fixed,ai:el('#ai').checked});
    el('textarea').value=result.key; el('#secret').hidden=false; el('textarea').select();
    await load();
  }).finally(()=>event.submitter.disabled=false);
};
run(load);
