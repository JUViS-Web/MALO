const MONTHS = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
const WEEKDAYS = ["Mo","Di","Mi","Do","Fr","Sa","So"];
const COLORS = ["#3478f6","#8a6de0","#e28a45","#26a58a","#e16b85","#64748b"];

const pad = n => String(n).padStart(2,"0");
const localDateKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const startOfDay = d => new Date(d.getFullYear(),d.getMonth(),d.getDate());
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const startOfWeek = d => { const x=startOfDay(d); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; };
const startOfMonth = d => new Date(d.getFullYear(),d.getMonth(),1);
const endOfMonth = d => new Date(d.getFullYear(),d.getMonth()+1,1);
const fmtDate = d => new Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"}).format(d);
const fmtLong = d => new Intl.DateTimeFormat("de-DE",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(d);
const fmtTime = d => new Intl.DateTimeFormat("de-DE",{hour:"2-digit",minute:"2-digit",hour12:false}).format(d);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const parseLocal = (date,time) => new Date(`${date}T${time || "00:00"}:00`);
const recurrenceName = rule => ({DAILY:"Täglich",WEEKLY:"Wöchentlich",MONTHLY:"Monatlich",YEARLY:"Jährlich"}[rule?.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/)?.[1]] || "Keine");

function addRecurrence(date,frequency) {
  const d = new Date(date);
  if(frequency==="DAILY") d.setDate(d.getDate()+1);
  if(frequency==="WEEKLY") d.setDate(d.getDate()+7);
  if(frequency==="MONTHLY") { const day=d.getDate(); d.setDate(1); d.setMonth(d.getMonth()+1); const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate(); d.setDate(Math.min(day,last)); }
  if(frequency==="YEARLY") { const month=d.getMonth(),day=d.getDate(); d.setDate(1); d.setFullYear(d.getFullYear()+1); d.setMonth(month); d.setDate(Math.min(day,new Date(d.getFullYear(),month+1,0).getDate())); }
  return d;
}
function expandEvent(event,rangeStart,rangeEnd,exceptions=[]) {
  const baseStart=new Date(event.starts_at), baseEnd=new Date(event.ends_at);
  const duration=baseEnd-baseStart;
  const frequency=event.recurrence_rule?.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/)?.[1];
  if(!frequency) return baseStart<rangeEnd && baseEnd>rangeStart && !exceptions.some(x=>x.event_id===event.id && new Date(x.occurrence_start).getTime()===baseStart.getTime()) ? [{...event,occurrenceStart:baseStart,occurrenceEnd:baseEnd}] : [];
  const result=[]; let cursor=new Date(baseStart); let guard=0;
  const until=event.recurrence_until?new Date(event.recurrence_until):null;
  while(cursor<rangeEnd && (!until || cursor<=until) && guard++<1200) {
    const occurrenceEnd=new Date(cursor.getTime()+duration);
    const skipped=exceptions.some(x=>x.event_id===event.id && new Date(x.occurrence_start).getTime()===cursor.getTime());
    if(occurrenceEnd>rangeStart && !skipped) result.push({...event,occurrenceStart:new Date(cursor),occurrenceEnd});
    cursor=addRecurrence(cursor,frequency);
  }
  return result;
}

export function mountCalendar({supabase,user,root}) {
  let calendars=[], activeCalendarId=null, events=[], exceptions=[], mode="week", anchor=new Date(), editing=null, selectedEvent=null, busy=false;
  root.innerHTML = `
    <div class="calendar-shell">
      <div class="calendar-heading">
        <div><div class="eyebrow">DEINE TERMINE</div><h1>Kalender</h1><p>Behalte deine Termine und deinen Alltag im Blick.</p></div>
        <button class="cal-primary" id="cal-new"><span>＋</span> Neuer Termin</button>
      </div>
      <div class="calendar-toolbar">
        <div class="cal-date-controls"><button class="cal-icon-btn" id="cal-prev" aria-label="Zurück">‹</button><button class="cal-today" id="cal-today">Heute</button><button class="cal-icon-btn" id="cal-next" aria-label="Weiter">›</button><strong id="cal-period"></strong></div>
        <div class="cal-toolbar-right"><select id="cal-select" aria-label="Kalender auswählen"></select><div class="cal-view-switch" role="group" aria-label="Kalenderansicht"><button data-mode="day">Tag</button><button data-mode="week" class="selected">Woche</button><button data-mode="month">Monat</button></div></div>
      </div>
      <div class="cal-status" id="cal-status" role="status"></div>
      <div class="cal-grid-wrap" id="cal-grid"></div>
      <div class="cal-legend"><span><i style="background:#3478f6"></i> Persönlich</span><span class="cal-legend-note">Wochenbeginn: Montag · Zeitzone: Europe/Berlin</span></div>
    </div>
    <div class="cal-modal-backdrop hidden" id="cal-detail-modal">
      <section class="cal-modal cal-detail-modal" role="dialog" aria-modal="true" aria-labelledby="cal-detail-title">
        <div class="cal-modal-head"><div><div class="eyebrow">TERMINDETAILS</div><h2 id="cal-detail-title">Termin</h2></div><button class="cal-icon-btn" id="cal-detail-close" aria-label="Schließen">×</button></div>
        <div class="cal-detail-content"><div class="cal-detail-status" id="cal-detail-status"></div><div class="cal-detail-line" id="cal-detail-time"></div><div class="cal-detail-line" id="cal-detail-location"></div><p class="cal-detail-description" id="cal-detail-description"></p></div>
        <div class="cal-modal-actions cal-detail-actions"><button type="button" class="cal-delete" id="cal-detail-delete">Löschen</button><button type="button" class="cal-cancel" id="cal-detail-cancel">Absagen</button><button type="button" class="cal-primary" id="cal-detail-edit">Bearbeiten</button></div>
      </section>
    </div>
    <div class="cal-modal-backdrop hidden" id="cal-series-delete-modal">
      <section class="cal-modal cal-series-choice" role="dialog" aria-modal="true" aria-labelledby="cal-series-delete-title">
        <div class="cal-modal-head"><div><div class="eyebrow">WIEDERKEHRENDER TERMIN</div><h2 id="cal-series-delete-title">Was möchtest du löschen?</h2></div><button class="cal-icon-btn" id="cal-series-delete-close" aria-label="Schließen">×</button></div>
        <p class="cal-detail-line">Wähle aus, wie weit die Löschung reichen soll.</p>
        <div class="cal-series-options">
          <button type="button" class="cal-series-option" data-delete-scope="one"><strong>Nur diesen Termin</strong><small>Alle anderen Termine der Serie bleiben bestehen.</small></button>
          <button type="button" class="cal-series-option" data-delete-scope="future"><strong>Diesen und alle folgenden</strong><small>Vergangene Termine bleiben im Kalender.</small></button>
          <button type="button" class="cal-series-option danger" data-delete-scope="all"><strong>Gesamte Serie</strong><small>Alle Termine dieser Serie werden entfernt.</small></button>
        </div>
      </section>
    </div>
    <div class="cal-modal-backdrop hidden" id="cal-modal">
      <section class="cal-modal" role="dialog" aria-modal="true" aria-labelledby="cal-modal-title">
        <div class="cal-modal-head"><div><div class="eyebrow">TERMIN VERWALTEN</div><h2 id="cal-modal-title">Neuer Termin</h2></div><button class="cal-icon-btn" id="cal-close" aria-label="Schließen">×</button></div>
        <form id="cal-form">
          <label class="cal-field full"><span>Titel *</span><input id="cal-title" maxlength="180" required placeholder="Worum geht es?"></label>
          <div class="cal-form-row"><label class="cal-field"><span>Beginn</span><input id="cal-start-date" type="date" required></label><label class="cal-field"><span>Uhrzeit</span><input id="cal-start-time" type="time" value="09:00"></label></div>
          <div class="cal-form-row" id="cal-end-row"><label class="cal-field"><span>Ende</span><input id="cal-end-date" type="date" required></label><label class="cal-field"><span>Uhrzeit</span><input id="cal-end-time" type="time" value="10:00"></label></div>
          <label class="cal-check"><input id="cal-all-day" type="checkbox"><span>Ganztägiger Termin</span></label>
          <label class="cal-field full"><span>Ort <small>Optional</small></span><input id="cal-location" maxlength="180" placeholder="Wo findet es statt?"></label>
          <label class="cal-field full"><span>Notizen <small>Optional</small></span><textarea id="cal-description" rows="3" placeholder="Weitere Informationen …"></textarea></label>
          <div class="cal-form-row"><label class="cal-field"><span>Wiederholen</span><select id="cal-repeat"><option value="">Nie</option><option value="DAILY">Täglich</option><option value="WEEKLY">Wöchentlich</option><option value="MONTHLY">Monatlich</option><option value="YEARLY">Jährlich</option></select></label><label class="cal-field"><span>Erinnerung</span><select id="cal-reminder"><option value="">Keine</option><option value="0">Zum Termin</option><option value="5">5 Minuten vorher</option><option value="15">15 Minuten vorher</option><option value="30">30 Minuten vorher</option><option value="60">1 Stunde vorher</option><option value="1440">1 Tag vorher</option></select></label></div>
          <div class="cal-field full"><span>Farbe</span><div class="cal-colors" id="cal-colors"></div></div>
          <p class="cal-form-message" id="cal-form-message" role="status"></p>
          <div class="cal-modal-actions"><button type="button" class="cal-delete hidden" id="cal-delete">Termin löschen</button><span></span><button type="button" class="cal-cancel" id="cal-cancel">Abbrechen</button><button class="cal-primary" id="cal-save" type="submit">Speichern</button></div>
        </form>
      </section>
    </div>`;
  const $ = id => root.querySelector("#"+id);
  let selectedColor=COLORS[0];

  function rangeForView() {
    if(mode==="day") { const s=startOfDay(anchor); return {start:s,end:addDays(s,1)}; }
    if(mode==="month") { const first=startOfMonth(anchor); const gridStart=startOfWeek(first); const last=endOfMonth(anchor); return {start:gridStart,end:addDays(startOfWeek(addDays(last,-1)),7)}; }
    const s=startOfWeek(anchor); return {start:s,end:addDays(s,7)};
  }
  function periodLabel() {
    if(mode==="day") return fmtLong(anchor);
    if(mode==="month") return `${MONTHS[anchor.getMonth()]} ${anchor.getFullYear()}`;
    const s=startOfWeek(anchor), e=addDays(s,6);
    return s.getMonth()===e.getMonth() ? `${s.getDate()}.–${e.getDate()}. ${MONTHS[e.getMonth()]} ${e.getFullYear()}` : `${s.getDate()}. ${MONTHS[s.getMonth()]} – ${e.getDate()}. ${MONTHS[e.getMonth()]} ${e.getFullYear()}`;
  }
  function setStatus(message="",error=false) { $("cal-status").textContent=message; $("cal-status").classList.toggle("error",error); }
  async function loadCalendars() {
    const {data,error}=await supabase.from("malo_calendars").select("id,name,color,calendar_type,timezone").order("created_at");
    if(error) throw error;
    calendars=data||[];
    if(!calendars.length) {
      const {data:created,error:createError}=await supabase.from("malo_calendars").insert({name:"Persönlich",owner_id:user.id,calendar_type:"personal"}).select().single();
      if(createError) throw createError;
      await supabase.from("malo_calendar_members").insert({calendar_id:created.id,user_id:user.id,role:"owner"});
      calendars=[created];
    }
    activeCalendarId=calendars[0].id;
    $("cal-select").innerHTML=calendars.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
    $("cal-select").value=activeCalendarId;
  }
  async function loadEvents() {
    if(!activeCalendarId) return;
    setStatus("Termine werden geladen …");
    const {data,error}=await supabase.from("malo_events").select("*").eq("calendar_id",activeCalendarId).order("starts_at");
    if(error) throw error;
    events=data||[];
    if(events.length){
      const {data:exceptionData,error:exceptionError}=await supabase.from("malo_event_exceptions").select("event_id,occurrence_start").in("event_id",events.map(event=>event.id));
      if(exceptionError) throw exceptionError;
      exceptions=exceptionData||[];
    }else exceptions=[];
    render();
    setStatus(events.length ? "" : "Noch keine Termine. Lege deinen ersten Termin an.");
  }
  function visibleOccurrences() {
    const {start,end}=rangeForView();
    return events.flatMap(e=>expandEvent(e,start,end,exceptions)).sort((a,b)=>a.occurrenceStart-b.occurrenceStart);
  }
  function eventNode(event,compact=false) {
    const item=document.createElement("button");
    item.type="button"; item.className="cal-event"+(compact?" compact":"")+(event.is_cancelled?" cancelled":"");
    item.style.setProperty("--event-color",event.color||calendars.find(c=>c.id===event.calendar_id)?.color||COLORS[0]);
    const time=event.all_day?"Ganztägig":fmtTime(event.occurrenceStart);
    const title=document.createElement("strong"); title.textContent=event.title;
    const when=document.createElement("small"); when.textContent=time+(event.recurrence_rule?" · ↻":"");
    item.append(when,title);
    item.addEventListener("click",()=>openDetails(event));
    return item;
  }
  function renderTimeline(days, occurrences, week=false) {
    const wrap=document.createElement("div");wrap.className="cal-timeline-wrap"+(week?" week":" day");
    const timeline=document.createElement("div");timeline.className="cal-timeline";
    const axis=document.createElement("div");axis.className="cal-time-axis";
    const axisHead=document.createElement("div");axisHead.className="cal-time-axis-head";axis.append(axisHead);
    const allDayAxis=document.createElement("div");allDayAxis.className="cal-all-day-axis";axis.append(allDayAxis);
    for(let hour=6;hour<=23;hour++){const label=document.createElement("span");label.textContent=String(hour).padStart(2,"0")+":00";axis.append(label);}
    timeline.append(axis);
    const columns=document.createElement("div");columns.className="cal-time-columns";
    days.forEach(date=>{
      const key=localDateKey(date),col=document.createElement("section");
      col.className="cal-time-day"+(key===localDateKey(new Date())?" is-today":"");
      const head=document.createElement("div");head.className="cal-time-day-head";
      head.innerHTML=`<span>${WEEKDAYS[(date.getDay()+6)%7]}</span><strong>${date.getDate()}</strong>`;
      const lane=document.createElement("div");lane.className="cal-time-lane";
      const dayEvents=occurrences.filter(e=>localDateKey(e.occurrenceStart)===key);
      const allDay=dayEvents.filter(e=>e.all_day);
      const allDayRow=document.createElement("div");allDayRow.className="cal-all-day-row";allDay.forEach(event=>allDayRow.append(eventNode(event,true)));
      col.append(head,allDayRow);
      for(let hour=6;hour<=23;hour++){const line=document.createElement("i");line.className="cal-hour-line";line.style.top=((hour-6)*64)+"px";lane.append(line);}
      dayEvents.filter(e=>!e.all_day).forEach(event=>{
        const start=event.occurrenceStart,end=event.occurrenceEnd;
        const startMinutes=(start.getHours()-6)*60+start.getMinutes();
        const duration=Math.max(30,(end-start)/60000);
        const top=Math.max(0,startMinutes)*64/60;
        const height=Math.max(28,Math.min(duration,1020)*64/60);
        if(start.getHours()<6 || start.getHours()>=23) return;
        const node=eventNode(event,true);node.classList.add("cal-timed-event");
        node.style.top=top+"px";node.style.height=height+"px";node.style.minHeight="0";
        lane.append(node);
      });
      col.append(lane);columns.append(col);
    });
    timeline.append(columns);wrap.append(timeline);return wrap;
  }
  function renderDayView(occurrences) {
    const day=startOfDay(anchor);
    const section=document.createElement("div");section.className="cal-day-view";
    section.append(renderTimeline([day],occurrences,false));
    return section;
  }
  function renderWeekView(occurrences) {
    const {start}=rangeForView();
    return renderTimeline(Array.from({length:7},(_,i)=>addDays(start,i)),occurrences,true);
  }
  function renderMonthView(occurrences) {
    const {start,end}=rangeForView();
    const grid=document.createElement("div");grid.className="cal-month-grid";
    WEEKDAYS.forEach(day=>{const h=document.createElement("div");h.className="cal-month-weekday";h.textContent=day;grid.append(h);});
    for(let d=new Date(start);d<end;d=addDays(d,1)){
      const key=localDateKey(d),cell=document.createElement("section");
      cell.className="cal-month-day"+(d.getMonth()!==anchor.getMonth()?" outside":"")+(key===localDateKey(new Date())?" is-today":"");
      const number=document.createElement("button");number.type="button";number.className="cal-month-date";number.textContent=d.getDate();number.addEventListener("click",()=>{anchor=new Date(d);mode="day";syncModeButtons();render();});cell.append(number);
      occurrences.filter(e=>localDateKey(e.occurrenceStart)===key).slice(0,3).forEach(e=>cell.append(eventNode(e,true)));
      const count=occurrences.filter(e=>localDateKey(e.occurrenceStart)===key).length;
      if(count>3){const more=document.createElement("small");more.className="cal-more";more.textContent=`+${count-3} weitere`;cell.append(more);}
      grid.append(cell);
    }
    return grid;
  }
  function render() {
    $("cal-period").textContent=periodLabel();
    const occurrences=visibleOccurrences();
    const grid=$("cal-grid");grid.replaceChildren();
    grid.append(mode==="day"?renderDayView(occurrences):mode==="month"?renderMonthView(occurrences):renderWeekView(occurrences));
  }
  function syncModeButtons(){root.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("selected",b.dataset.mode===mode));}
  function openDetails(event) {
    selectedEvent=event;
    $("cal-detail-title").textContent=event.title;
    const start=event.occurrenceStart||new Date(event.starts_at),end=event.occurrenceEnd||new Date(event.ends_at);
    $("cal-detail-time").textContent=event.all_day?"Ganztägig · "+fmtDate(start):fmtDate(start)+" · "+fmtTime(start)+"–"+fmtTime(end);
    $("cal-detail-location").textContent=event.location||"Kein Ort angegeben";
    $("cal-detail-description").textContent=event.description||"Keine weiteren Notizen.";
    $("cal-detail-status").textContent=event.is_cancelled?"Abgesagt":(event.recurrence_rule?"Wiederkehrender Termin":"Geplant");
    $("cal-detail-status").classList.toggle("cancelled",!!event.is_cancelled);
    $("cal-detail-cancel").textContent=event.is_cancelled?"Absage zurücknehmen":"Absagen";
    $("cal-detail-modal").classList.remove("hidden");
  }
  function closeDetails(){ $("cal-detail-modal").classList.add("hidden");selectedEvent=null; }
  async function toggleCancelled(){
    if(!selectedEvent)return;
    const next=!selectedEvent.is_cancelled;
    const {error}=await supabase.from("malo_events").update({is_cancelled:next,updated_at:new Date().toISOString()}).eq("id",selectedEvent.id);
    if(error){$("cal-detail-status").textContent=error.message;return;}
    closeDetails();await loadEvents();
  }
  function closeModal(){ $("cal-modal").classList.add("hidden"); editing=null; }
  function openModal(event=null) {
    editing=event;
    const start=event?new Date(event.starts_at):new Date(anchor);
    const end=event?new Date(event.ends_at):new Date(start.getTime()+3600000);
    if(!event){start.setHours(Math.min(23,new Date().getHours()+1),0,0,0);end.setTime(start.getTime()+3600000);}
    $("cal-modal-title").textContent=event?"Termin bearbeiten":"Neuer Termin";
    $("cal-title").value=event?.title||"";
    $("cal-start-date").value=localDateKey(start);$("cal-start-time").value=`${pad(start.getHours())}:${pad(start.getMinutes())}`;
    $("cal-end-date").value=localDateKey(end);$("cal-end-time").value=`${pad(end.getHours())}:${pad(end.getMinutes())}`;
    $("cal-all-day").checked=!!event?.all_day;
    $("cal-location").value=event?.location||"";$("cal-description").value=event?.description||"";
    $("cal-repeat").value=event?.recurrence_rule?.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/)?.[1]||"";
    $("cal-reminder").value=event?.reminder_minutes?.length?String(event.reminder_minutes[0]):"";
    selectedColor=event?.color||calendars.find(c=>c.id===activeCalendarId)?.color||COLORS[0];
    $("cal-delete").classList.toggle("hidden",!event);
    $("cal-form-message").textContent="";
    $("cal-colors").innerHTML=COLORS.map(c=>`<button type="button" class="cal-color-dot ${c===selectedColor?"chosen":""}" data-color="${c}" style="--swatch:${c}" aria-label="Farbe ${c}"></button>`).join("");
    $("cal-colors").querySelectorAll("[data-color]").forEach(b=>b.addEventListener("click",()=>{selectedColor=b.dataset.color;$("cal-colors").querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("chosen",x===b));}));
    toggleAllDay();
    $("cal-modal").classList.remove("hidden");$("cal-title").focus();
  }
  function toggleAllDay(){const all=$("cal-all-day").checked;$("cal-start-time").disabled=all;$("cal-end-time").disabled=all;}
  $("cal-all-day").addEventListener("change",toggleAllDay);
  async function saveEvent(e) {
    e.preventDefault();if(busy)return;
    const title=$("cal-title").value.trim();
    const startDate=$("cal-start-date").value,endDate=$("cal-end-date").value;
    const allDay=$("cal-all-day").checked;
    let start=parseLocal(startDate,allDay?"00:00":$("cal-start-time").value);
    let end=parseLocal(endDate,allDay?"00:00":$("cal-end-time").value);
    if(allDay && endDate===startDate) end=addDays(end,1);
    if(!title||!startDate||!endDate||end<=start){$("cal-form-message").textContent="Bitte prüfe Titel, Datum und Endzeit.";return;}
    const reminder=$("cal-reminder").value;
    const payload={calendar_id:activeCalendarId,created_by:user.id,title,description:$("cal-description").value.trim()||null,location:$("cal-location").value.trim()||null,starts_at:start.toISOString(),ends_at:end.toISOString(),all_day:allDay,color:selectedColor,recurrence_rule:$("cal-repeat").value?`FREQ=${$("cal-repeat").value}`:null,reminder_minutes:reminder===""?[]:[Number(reminder)],updated_at:new Date().toISOString()};
    busy=true;$("cal-save").disabled=true;$("cal-save").textContent="Speichert …";
    try{
      const result=editing
        ? await supabase.from("malo_events").update(payload).eq("id",editing.id).select().single()
        : await supabase.from("malo_events").insert(payload).select().single();
      if(result.error)throw result.error;
      closeModal();await loadEvents();
    }catch(err){$("cal-form-message").textContent=err.message||"Der Termin konnte nicht gespeichert werden.";}
    finally{busy=false;$("cal-save").disabled=false;$("cal-save").textContent="Speichern";}
  }
  function closeSeriesDelete(){ $("cal-series-delete-modal").classList.add("hidden"); }
  async function deleteSelectedOccurrence(scope){
    const event=selectedEvent;
    if(!event)return;
    const occurrenceStart=event.occurrenceStart||new Date(event.starts_at);
    let result;
    if(scope==="one"){
      result=await supabase.from("malo_event_exceptions").insert({event_id:event.id,occurrence_start:occurrenceStart.toISOString(),created_by:user.id});
    }else if(scope==="future" && occurrenceStart.getTime()>new Date(event.starts_at).getTime()){
      const cutoff=new Date(occurrenceStart.getTime()-1);
      result=await supabase.from("malo_events").update({recurrence_until:cutoff.toISOString(),updated_at:new Date().toISOString()}).eq("id",event.id);
    }else{
      result=await supabase.from("malo_events").delete().eq("id",event.id);
    }
    if(result.error){setStatus(result.error.message,true);return;}
    closeSeriesDelete();closeDetails();await loadEvents();
  }
  async function deleteEvent(){
    if(!editing)return;
    const event=editing;
    if(event.recurrence_rule && event.occurrenceStart){
      selectedEvent=event;
      $("cal-series-delete-modal").classList.remove("hidden");
      return;
    }
    if(!confirm("Diesen Termin wirklich löschen?"))return;
    const {error}=await supabase.from("malo_events").delete().eq("id",event.id);
    if(error){$("cal-form-message").textContent=error.message;return;}
    closeModal();await loadEvents();
  }

  $("cal-form").addEventListener("submit",saveEvent);
  $("cal-detail-close").addEventListener("click",closeDetails);
  $("cal-detail-modal").addEventListener("click",e=>{if(e.target===$("cal-detail-modal"))closeDetails();});
  $("cal-detail-edit").addEventListener("click",()=>{const event=selectedEvent;closeDetails();openModal(event);});
  $("cal-detail-delete").addEventListener("click",()=>{
    if(selectedEvent?.recurrence_rule){$("cal-series-delete-modal").classList.remove("hidden");return;}
    editing=selectedEvent;closeDetails();deleteEvent();
  });
  $("cal-series-delete-close").addEventListener("click",closeSeriesDelete);
  $("cal-series-delete-modal").addEventListener("click",e=>{if(e.target===$("cal-series-delete-modal"))closeSeriesDelete();});
  root.querySelectorAll("[data-delete-scope]").forEach(button=>button.addEventListener("click",()=>deleteSelectedOccurrence(button.dataset.deleteScope)));
  $("cal-detail-cancel").addEventListener("click",toggleCancelled);
  $("cal-close").addEventListener("click",closeModal);$("cal-cancel").addEventListener("click",closeModal);
  $("cal-modal").addEventListener("click",e=>{if(e.target===$("cal-modal"))closeModal();});
  $("cal-delete").addEventListener("click",deleteEvent);
  $("cal-new").addEventListener("click",()=>openModal());
  $("cal-prev").addEventListener("click",()=>{if(mode==="day")anchor=addDays(anchor,-1);else if(mode==="week")anchor=addDays(anchor,-7);else anchor=new Date(anchor.getFullYear(),anchor.getMonth()-1,1);render();});
  $("cal-next").addEventListener("click",()=>{if(mode==="day")anchor=addDays(anchor,1);else if(mode==="week")anchor=addDays(anchor,7);else anchor=new Date(anchor.getFullYear(),anchor.getMonth()+1,1);render();});
  $("cal-today").addEventListener("click",()=>{anchor=new Date();render();});
  $("cal-select").addEventListener("change",async e=>{activeCalendarId=e.target.value;await loadEvents();});
  root.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{mode=b.dataset.mode;syncModeButtons();render();}));
  loadCalendars().then(loadEvents).catch(error=>setStatus(error.message||"Kalender konnte nicht geladen werden.",true));
  return {refresh:loadEvents};
}
