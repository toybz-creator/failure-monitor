import {invoke, view} from '@forge/bridge';
const el = selector=>document.querySelector(selector);
let selectedProject;
const call = (action,data={})=>invoke('connections',{action,projectId:selectedProject,...data});
const status = message=>el('#status').textContent=message;
const hide = ()=>{ el('textarea').value=''; el('#secret').hidden=true; };
el('#hide').onclick=hide;
el('#copy').onclick=()=>run(async()=>{
  const field=el('textarea'); field.select();
  if (!document.execCommand('copy')) return status('Select and copy the key manually.');
  status('Key copied. Store it securely in your application environment.');
});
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
  } finally { button.disabled=false; button.textContent='Send test report to Jira'; }
});
async function run(task) {
  try { await task(); } catch { status('Could not complete this action. Check project admin permissions and connection settings, then refresh.'); }
}
async function load() {
  const {types,project,keys}=await call('list');
  status('Jira project · '+project);
  el('#type').replaceChildren(...types.map(t=>new Option(t.name,t.name)));
  const bug=types.find(t=>t.name.toLowerCase()==='bug');
  if(bug) el('#type').value=bug.name;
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
    row.append([key.service || 'Project key',key.issueType,key.created,key.id.slice(-6),key.health||'No reports yet'].join(' · '));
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
  if(!fixed.length) return status('Open Advanced settings and choose a fixed status.');
  const button=event.submitter;
  button.disabled=true;
  run(async()=>{
    hide();
    const result=await call('create',{issueType:el('#type').value,fixed});
    el('textarea').value=result.key; el('#secret').hidden=false; el('textarea').select();
    await load();
  }).finally(()=>button.disabled=false);
};
el('#project').onchange=()=>el('#continue').disabled=!el('#project').value;
el('#continue').onclick=()=>run(async()=>{
  selectedProject=el('#project').value;
  await load();
  el('#selection').hidden=true;
});
run(async()=>{
  const context=await view.getContext();
  if(context.extension?.project?.id) return load();
  const {projects}=await call('projects');
  el('#project').append(...projects.map(p=>new Option(p.name+' ('+p.key+')',p.id)));
  el('#selection').hidden=false;
  status(projects.length ? 'Select a project you administer.' : 'No projects with administration access found.');
});
