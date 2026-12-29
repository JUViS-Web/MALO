const $ = (id, root=document) => root.querySelector("#"+id);
const pad = n => String(n).padStart(2,"0");
const localInput = value => {
  if (!value) return "";
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dateLabel = value => value ? new Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(value)) : "Ohne Fälligkeit";
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export function mountTasks({supabase,user,root}) {
  let calendars=[], activeCalendarId=null, tasks=[], filter="open", search="", editing=null, busy=false;
  root.innerHTML = `
    <div class="tasks-shell">
      <div class="tasks-heading">
        <div><div class="eyebrow">DEINE ORGANISATION</div><h1>Aufgaben</h1><p>Alles, was du erledigen möchtest – an einem Ort.</p></div>
        <button class="task-primary" id="task-new">＋ Neue Aufgabe</button>
      </div>
      <div class="tasks-toolbar">
        <div class="task-filters" role="group" aria-label="Aufgaben filtern">
          <button data-filter="open" class="selected">Offen</button>
          <button data-filter="all">Alle</button>
          <button data-filter="completed">Erledigt</button>
        </div>
        <div class="task-tools"><select id="task-calendar" aria-label="Liste auswählen"></select><input id="task-search" type="search" placeholder="Aufgaben suchen …" aria-label="Aufgaben suchen"></div>
      </div>
      <div class="task-summary" id="task-summary"></div>
      <div class="task-list" id="task-list" aria-live="polite"></div>
      <div class="task-modal-backdrop hidden" id="task-modal">
        <section class="task-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
          <div class="task-modal-head"><div><div class="eyebrow">AUFGABE VERWALTEN</div><h2 id="task-modal-title">Neue Aufgabe</h2></div><button class="task-close" id="task-close" aria-label="Schließen">×</button></div>
          <form id="task-form">
            <label class="task-field"><span>Aufgabe *</span><input id="task-title" maxlength="180" required placeholder="Was möchtest du erledigen?"></label>
            <label class="task-field"><span>Beschreibung <small>Optional</small></span><textarea id="task-description" rows="3" placeholder="Weitere Informationen …"></textarea></label>
            <div class="task-form-row">
              <label class="task-field"><span>Fällig am</span><input id="task-due" type="datetime-local"></label>
              <label class="task-field"><span>Priorität</span><select id="task-priority"><option value="low">Niedrig</option><option value="normal" selected>Normal</option><option value="high">Hoch</option></select></label>
            </div>
            <label class="task-field"><span>Status</span><select id="task-status"><option value="open">Offen</option><option value="in_progress">In Bearbeitung</option><option value="completed">Erledigt</option></select></label>
            <p class="task-form-message" id="task-message" role="status"></p>
            <div class="task-modal-actions"><button type="button" class="task-delete hidden" id="task-delete">Löschen</button><span></span><button type="button" class="task-secondary" id="task-cancel">Abbrechen</button><button type="submit" class="task-primary" id="task-save">Speichern</button></div>
          </form>
        </section>
      </div>
    </div>`;
  const el=id=>$(id,root);

  function setMessage(message=""){el("task-message").textContent=message;}
  function visibleTasks(){
    const term=search.trim().toLocaleLowerCase("de");
    return tasks.filter(task=>{
      const matchesFilter=filter==="all" || (filter==="completed" ? task.status==="completed" : task.status!=="completed");
      const matchesSearch=!term || (task.title+" "+(task.description||"")).toLocaleLowerCase("de").includes(term);
      return matchesFilter && matchesSearch;
    }).sort((a,b)=>{
      if(a.status==="completed" && b.status!=="completed") return 1;
      if(b.status==="completed" && a.status!=="completed") return -1;
      if(!a.due_at && b.due_at) return 1;
      if(a.due_at && !b.due_at) return -1;
      return (a.due_at||"").localeCompare(b.due_at||"") || ({high:0,normal:1,low:2}[a.priority]-{high:0,normal:1,low:2}[b.priority]) || a.created_at.localeCompare(b.created_at);
    });
  }
  function render(){
    const open=tasks.filter(t=>t.status!=="completed").length;
    const done=tasks.length-open;
    el("task-summary").textContent=`${open} offen · ${done} erledigt`;
    const list=el("task-list");list.replaceChildren();
    const rows=visibleTasks();
    if(!rows.length){
      const empty=document.createElement("div");empty.className="task-empty";
      const title=document.createElement("strong");
      title.textContent=search?"Keine passenden Aufgaben gefunden.":filter==="completed"?"Noch keine Aufgaben erledigt.":"Keine offenen Aufgaben.";
      const note=document.createElement("p");note.textContent=search?"Passe den Suchbegriff an.":"Lege eine Aufgabe an, damit du sie im Blick behältst.";
      empty.append(title,note);list.append(empty);return;
    }
    rows.forEach(task=>{
      const row=document.createElement("article");row.className="task-row"+(task.status==="completed"?" is-completed":"");
      const check=document.createElement("button");check.type="button";check.className="task-check"+(task.status==="completed"?" checked":"");check.setAttribute("aria-label",task.status==="completed"?"Als offen markieren":"Als erledigt markieren");check.textContent=task.status==="completed"?"✓":"";
      check.addEventListener("click",()=>toggleComplete(task));
      const body=document.createElement("button");body.type="button";body.className="task-body";
      const title=document.createElement("strong");title.textContent=task.title;
      const meta=document.createElement("span");meta.className="task-meta";
      const due=document.createElement("span");due.textContent=task.due_at?dateLabel(task.due_at):"Ohne Fälligkeit";
      const priority=document.createElement("span");priority.className="task-priority "+task.priority;priority.textContent=({low:"Niedrig",normal:"Normal",high:"Hoch"})[task.priority];
      meta.append(due,priority);body.append(title);
      if(task.description){const desc=document.createElement("small");desc.textContent=task.description;body.append(desc);}
      body.append(meta);body.addEventListener("click",()=>openEditor(task));
      const state=document.createElement("span");state.className="task-state";state.textContent=task.status==="completed"?"Erledigt":task.status==="in_progress"?"In Arbeit":"Offen";
      row.append(check,body,state);list.append(row);
    });
  }
  async function load(){
    el("task-list").innerHTML='<div class="task-empty"><strong>Aufgaben werden geladen …</strong></div>';
    const {data:calendarData,error:calendarError}=await supabase.from("malo_calendars").select("id,name,color,calendar_type").order("created_at");
    if(calendarError) throw calendarError;
    calendars=calendarData||[];
    if(!calendars.length){
      const {data:created,error}=await supabase.from("malo_calendars").insert({name:"Persönlich",owner_id:user.id,calendar_type:"personal"}).select().single();
      if(error) throw error;
      await supabase.from("malo_calendar_members").insert({calendar_id:created.id,user_id:user.id,role:"owner"});
      calendars=[created];
    }
    activeCalendarId=calendars[0].id;
    el("task-calendar").innerHTML=calendars.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
    await loadTasks();
  }
  async function loadTasks(){
    const {data,error}=await supabase.from("malo_tasks").select("*").eq("calendar_id",activeCalendarId).order("due_at",{ascending:true,nullsFirst:false});
    if(error) throw error;
    tasks=data||[];render();
  }
  function openEditor(task=null){
    editing=task;
    el("task-modal-title").textContent=task?"Aufgabe bearbeiten":"Neue Aufgabe";
    el("task-title").value=task?.title||"";
    el("task-description").value=task?.description||"";
    el("task-due").value=localInput(task?.due_at);
    el("task-priority").value=task?.priority||"normal";
    el("task-status").value=task?.status||"open";
    el("task-delete").classList.toggle("hidden",!task);
    setMessage();el("task-modal").classList.remove("hidden");el("task-title").focus();
  }
  function closeEditor(){el("task-modal").classList.add("hidden");editing=null;}
  async function save(event){
    event.preventDefault();if(busy)return;
    const title=el("task-title").value.trim();
    if(!title){setMessage("Bitte gib der Aufgabe einen Titel.");return;}
    const status=el("task-status").value;
    const payload={calendar_id:activeCalendarId,created_by:user.id,title,description:el("task-description").value.trim()||null,due_at:el("task-due").value?new Date(el("task-due").value).toISOString():null,priority:el("task-priority").value,status,completed_at:status==="completed"?(editing?.completed_at||new Date().toISOString()):null,updated_at:new Date().toISOString()};
    busy=true;el("task-save").disabled=true;el("task-save").textContent="Speichert …";
    try{
      const result=editing?await supabase.from("malo_tasks").update(payload).eq("id",editing.id).select().single():await supabase.from("malo_tasks").insert(payload).select().single();
      if(result.error)throw result.error;
      closeEditor();await loadTasks();
    }catch(error){setMessage(error.message||"Die Aufgabe konnte nicht gespeichert werden.");}
    finally{busy=false;el("task-save").disabled=false;el("task-save").textContent="Speichern";}
  }
  async function toggleComplete(task){
    const status=task.status==="completed"?"open":"completed";
    const {error}=await supabase.from("malo_tasks").update({status,completed_at:status==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",task.id);
    if(error){el("task-summary").textContent=error.message;return;}
    await loadTasks();
  }
  async function deleteTask(){
    if(!editing||!confirm("Diese Aufgabe wirklich löschen?"))return;
    const {error}=await supabase.from("malo_tasks").delete().eq("id",editing.id);
    if(error){setMessage(error.message);return;}
    closeEditor();await loadTasks();
  }
  el("task-form").addEventListener("submit",save);
  el("task-new").addEventListener("click",()=>openEditor());
  el("task-close").addEventListener("click",closeEditor);
  el("task-cancel").addEventListener("click",closeEditor);
  el("task-modal").addEventListener("click",event=>{if(event.target===el("task-modal"))closeEditor();});
  el("task-delete").addEventListener("click",deleteTask);
  el("task-calendar").addEventListener("change",async event=>{activeCalendarId=event.target.value;await loadTasks();});
  el("task-search").addEventListener("input",event=>{search=event.target.value;render();});
  root.querySelectorAll("[data-filter]").forEach(button=>button.addEventListener("click",()=>{filter=button.dataset.filter;root.querySelectorAll("[data-filter]").forEach(item=>item.classList.toggle("selected",item===button));render();}));
  load().catch(error=>{el("task-list").innerHTML=`<div class="task-empty error"><strong>Aufgaben konnten nicht geladen werden.</strong><p>${escapeHtml(error.message||"Unbekannter Fehler")}</p></div>`;});
  return {refresh:loadTasks};
}
