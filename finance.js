const $=(id,root=document)=>root.querySelector("#"+id);
const money=value=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(Number(value||0));
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>new Date().toISOString().slice(0,10);
const categories=["Wohnen","Lebensmittel","Mobilität","Freizeit","Schule","Gesundheit","Kleidung","Gehalt","Taschengeld","Geschenk","Sparen","Sonstiges"];
export function mountFinance({supabase,user,root}){
 let financeUserId=null;
 let spaces=[],spaceId=null,accounts=[],transactions=[],editing=null,busy=false,filter="all";
 root.innerHTML=`
 <div class="finance-shell">
  <header class="finance-heading"><div><div class="eyebrow">DEIN GELD IM BLICK</div><h1>Finanzen</h1><p>Verwalte Konten, Einnahmen und Ausgaben an einem Ort.</p></div><button class="fin-primary" id="fin-add-transaction">＋ Buchung</button></header>
  <div class="fin-spacebar"><label>Finanzbereich<select id="fin-space"></select></label><button class="fin-secondary" id="fin-new-space">＋ Bereich</button><button class="fin-secondary" id="fin-new-account">＋ Konto</button><button class="fin-secondary" id="fin-invite">Mitglied einladen</button></div>
  <section class="fin-overview"><article class="fin-total"><span>Gesamtbestand</span><strong id="fin-total">–</strong><small>Summe aller aktiven virtuellen Konten</small></article><article><span>Einnahmen im Monat</span><strong id="fin-income">–</strong></article><article><span>Ausgaben im Monat</span><strong id="fin-expense">–</strong></article></section>
  <section class="fin-section"><div class="fin-section-head"><div><h2>Deine Konten</h2><p>Virtuelle Konten mit selbst gepflegtem Bestand.</p></div></div><div class="fin-accounts" id="fin-accounts"></div></section>
  <section class="fin-section"><div class="fin-section-head"><div><h2>Buchungen</h2><p>Deine letzten Einnahmen und Ausgaben.</p></div><select id="fin-filter"><option value="all">Alle Buchungen</option><option value="income">Einnahmen</option><option value="expense">Ausgaben</option></select></div><div class="fin-transactions" id="fin-transactions"></div></section>
  <div class="fin-backdrop hidden" id="fin-modal"><section class="fin-modal" role="dialog" aria-modal="true" aria-labelledby="fin-modal-title"><header><div><div class="eyebrow">FINANZEN VERWALTEN</div><h2 id="fin-modal-title">Neue Buchung</h2></div><button id="fin-close" class="fin-close" aria-label="Schließen">×</button></header><form id="fin-form"><div id="fin-transaction-fields"><label class="fin-field">Art<select id="fin-type"><option value="expense">Ausgabe</option><option value="income">Einnahme</option></select></label><label class="fin-field">Betrag in Euro<input id="fin-amount" type="number" min="0.01" step="0.01" required placeholder="0,00"></label><label class="fin-field">Konto<select id="fin-account" required></select></label><label class="fin-field">Kategorie<select id="fin-category"></select></label><label class="fin-field">Datum<input id="fin-date" type="date" required></label><label class="fin-field">Beschreibung<input id="fin-description" maxlength="180" placeholder="Optional"></label></div><div id="fin-account-fields" class="hidden"><label class="fin-field">Kontoname<input id="fin-account-name" maxlength="80" placeholder="z. B. Bargeld" required></label><label class="fin-field">Kontotyp<select id="fin-account-type"><option value="cash">Bargeld</option><option value="checking">Girokonto</option><option value="savings">Sparkonto</option><option value="other">Sonstiges</option></select></label><label class="fin-field">Startbestand in Euro<input id="fin-opening" type="number" step="0.01" value="0"></label></div><div id="fin-space-fields" class="hidden"><label class="fin-field">Name des Bereichs<input id="fin-space-name" maxlength="100" placeholder="z. B. Haushalt" required></label><label class="fin-field">Art<select id="fin-space-type"><option value="private">Privat</option><option value="shared">Gemeinsam</option></select></label><p class="fin-hint">Gemeinsame Bereiche werden erst nach dem Hinzufügen weiterer Mitglieder geteilt. Bis dahin sind sie nur für dich sichtbar.</p></div><p id="fin-message" class="fin-message" role="status"></p><footer><button type="button" class="fin-delete hidden" id="fin-delete">Löschen</button><span class="fin-footer-spacer"></span><button type="button" class="fin-secondary" id="fin-cancel">Abbrechen</button><button type="submit" class="fin-primary" id="fin-save">Speichern</button></footer></form></section></div>
 </div>`;
 const el=id=>$(id,root);
 const modal=(kind)=>{editing=null;el("fin-delete").classList.add("hidden");el("fin-modal").classList.remove("hidden");el("fin-transaction-fields").classList.toggle("hidden",kind!=="transaction");el("fin-account-fields").classList.toggle("hidden",kind!=="account");el("fin-space-fields").classList.toggle("hidden",kind!=="space");el("fin-modal-title").textContent=kind==="account"?"Neues Konto":kind==="space"?"Neuer Finanzbereich":"Neue Buchung";el("fin-message").textContent="";el("fin-form").dataset.kind=kind;};
 function close(){el("fin-modal").classList.add("hidden");}
 function fillAccounts(){el("fin-account").innerHTML=accounts.filter(a=>!a.is_archived).map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join("");}
 function accountBalance(a){return Number(a.opening_balance)+transactions.filter(t=>t.account_id===a.id).reduce((sum,t)=>sum+(t.transaction_type==="income"||t.transaction_type==="transfer_in"?1:-1)*Number(t.amount),0);}
 function render(){
  const active=accounts.filter(a=>!a.is_archived);el("fin-total").textContent=money(active.reduce((s,a)=>s+accountBalance(a),0));
  const now=new Date(),month=now.getMonth(),year=now.getFullYear();const monthly=transactions.filter(t=>{const d=new Date(t.booked_on+"T12:00:00");return d.getMonth()===month&&d.getFullYear()===year;});
  el("fin-income").textContent=money(monthly.filter(t=>t.transaction_type==="income").reduce((s,t)=>s+Number(t.amount),0));
  el("fin-expense").textContent=money(monthly.filter(t=>t.transaction_type==="expense").reduce((s,t)=>s+Number(t.amount),0));
  const cards=el("fin-accounts");cards.replaceChildren();
  if(!active.length){cards.innerHTML='<div class="fin-empty">Noch keine Konten. Lege dein erstes virtuelles Konto an.</div>';}
  active.forEach(a=>{const card=document.createElement("article");card.className="fin-account";const top=document.createElement("div");top.className="fin-account-top";const name=document.createElement("strong");name.textContent=a.name;const type=document.createElement("span");type.textContent=({cash:"Bargeld",checking:"Girokonto",savings:"Sparkonto",other:"Sonstiges"})[a.account_type];top.append(name,type);const balance=document.createElement("b");balance.textContent=money(accountBalance(a));const start=document.createElement("small");start.textContent="Startbestand "+money(a.opening_balance);card.append(top,balance,start);cards.append(card);});
  const list=el("fin-transactions");list.replaceChildren();const rows=transactions.filter(t=>filter==="all"||t.transaction_type===filter).slice().sort((a,b)=>b.booked_on.localeCompare(a.booked_on)||b.created_at.localeCompare(a.created_at));
  if(!rows.length){list.innerHTML='<div class="fin-empty">Noch keine Buchungen in diesem Bereich.</div>';return;}
  rows.forEach(t=>{const row=document.createElement("article");row.className="fin-transaction";const info=document.createElement("div");info.className="fin-transaction-info";const title=document.createElement("strong");title.textContent=t.description||t.category;const meta=document.createElement("small");const acc=accounts.find(a=>a.id===t.account_id);meta.textContent=(acc?.name||"Konto")+" · "+new Intl.DateTimeFormat("de-DE").format(new Date(t.booked_on+"T12:00:00"))+" · "+t.category;info.append(title,meta);const amount=document.createElement("b");amount.className=t.transaction_type==="income"?"positive":"negative";amount.textContent=(t.transaction_type==="income"?"+":"−")+money(t.amount);row.append(info,amount);row.tabIndex=0;row.setAttribute("role","button");row.setAttribute("aria-label","Buchung bearbeiten: "+(t.description||t.category));row.addEventListener("click",()=>editTransaction(t));list.append(row);});
 }
 async function load(){
  const {data:authData,error:authError}=await supabase.auth.getUser();
  if(authError)throw authError;
  financeUserId=authData?.user?.id;
  if(!financeUserId)throw Error("Deine Anmeldung ist nicht mehr gültig. Bitte melde dich erneut an.");
  const {data:s,error}=await supabase.from("malo_finance_spaces").select("*").order("created_at");if(error)throw error;spaces=s||[];
  if(!spaces.length){const {data:newId,error:e}=await supabase.rpc("malo_create_finance_space",{space_name:"Meine Finanzen",requested_type:"private"});if(e)throw e;const {data:created,error:readError}=await supabase.from("malo_finance_spaces").select("*").eq("id",newId).single();if(readError)throw readError;spaces=[created];}
  if(!spaceId||!spaces.some(s=>s.id===spaceId))spaceId=spaces[0].id;
  el("fin-space").innerHTML=spaces.map(s=>`<option value="${s.id}">${esc(s.name)} · ${s.space_type==="shared"?"Gemeinsam":"Privat"}</option>`).join("");el("fin-space").value=spaceId;await loadData();
 }
 async function loadData(){
  const [a,t]=await Promise.all([supabase.from("malo_finance_accounts").select("*").eq("space_id",spaceId).order("created_at"),supabase.from("malo_finance_transactions").select("*").eq("space_id",spaceId).order("booked_on",{ascending:false}).limit(150)]);
  if(a.error)throw a.error;if(t.error)throw t.error;accounts=a.data||[];transactions=t.data||[];fillAccounts();render();
 }
 function editTransaction(t){editing=t;fillAccounts();modal("transaction");el("fin-modal-title").textContent="Buchung bearbeiten";el("fin-type").value=t.transaction_type;el("fin-amount").value=t.amount;el("fin-account").value=t.account_id;el("fin-category").value=t.category;el("fin-date").value=t.booked_on;el("fin-description").value=t.description||"";el("fin-delete").classList.remove("hidden");}
 async function save(event){
  event.preventDefault();if(busy)return;busy=true;el("fin-save").disabled=true;el("fin-save").textContent="Speichert …";const kind=el("fin-form").dataset.kind;
  try{
   if(kind==="space"){const name=el("fin-space-name").value.trim();if(!name)throw Error("Bitte gib dem Bereich einen Namen.");const {data:newId,error}=await supabase.rpc("malo_create_finance_space",{space_name:name,requested_type:el("fin-space-type").value});if(error)throw error;spaceId=newId;await load();close();return;}
   if(kind==="account"){const name=el("fin-account-name").value.trim();if(!name)throw Error("Bitte gib dem Konto einen Namen.");const opening=Number(el("fin-opening").value||0);if(!Number.isFinite(opening)||opening<0)throw Error("Der Startbestand darf nicht negativ sein.");const {error}=await supabase.rpc("malo_create_finance_account",{target_space:spaceId,account_name:name,requested_account_type:el("fin-account-type").value,starting_balance:opening});if(error)throw error;await loadData();close();return;}
   const amount=Number(el("fin-amount").value);if(!Number.isFinite(amount)||amount<=0)throw Error("Bitte gib einen gültigen Betrag ein.");
   const payload={space_id:spaceId,account_id:el("fin-account").value,created_by:financeUserId,transaction_type:el("fin-type").value,amount,category:el("fin-category").value,description:el("fin-description").value.trim()||null,booked_on:el("fin-date").value};
   const result=editing?await supabase.from("malo_finance_transactions").update({...payload,created_by:undefined}).eq("id",editing.id):await supabase.from("malo_finance_transactions").insert(payload);if(result.error)throw result.error;await loadData();close();
  }catch(error){el("fin-message").textContent=error.message||"Speichern fehlgeschlagen.";}finally{busy=false;el("fin-save").disabled=false;el("fin-save").textContent="Speichern";}
 }
 el("fin-category").innerHTML=categories.map(c=>`<option>${c}</option>`).join("");el("fin-date").value=today();
 el("fin-add-transaction").addEventListener("click",()=>{editing=null;fillAccounts();if(!accounts.length){alert("Lege zuerst ein Konto an.");return;}el("fin-date").value=today();modal("transaction");});
 el("fin-new-account").addEventListener("click",()=>modal("account"));el("fin-new-space").addEventListener("click",()=>modal("space"));
 el("fin-invite").addEventListener("click",async()=>{const current=spaces.find(s=>s.id===spaceId);if(current?.space_type!=="shared"){alert("Mitglieder können nur in gemeinsamen Finanzbereichen eingeladen werden.");return;}const email=prompt("E-Mail-Adresse des MALO-Mitglieds:");if(!email?.trim())return;const {error}=await supabase.rpc("malo_add_finance_member",{target_space:spaceId,member_email:email.trim()});if(error)alert(error.message);else alert("Mitglied wurde zum gemeinsamen Finanzbereich hinzugefügt.");});
 el("fin-space").addEventListener("change",async e=>{spaceId=e.target.value;await loadData();});
 el("fin-filter").addEventListener("change",e=>{filter=e.target.value;render();});
 el("fin-delete").addEventListener("click",async()=>{if(!editing||!confirm("Diese Buchung wirklich löschen?"))return;const {error}=await supabase.from("malo_finance_transactions").delete().eq("id",editing.id);if(error){el("fin-message").textContent=error.message;return;}editing=null;await loadData();close();});
 el("fin-close").addEventListener("click",close);el("fin-cancel").addEventListener("click",close);el("fin-modal").addEventListener("click",e=>{if(e.target===el("fin-modal"))close();});el("fin-form").addEventListener("submit",save);
 load().catch(error=>{el("fin-transactions").innerHTML='<div class="fin-empty fin-error">'+esc(error.message||"Finanzen konnten nicht geladen werden.")+'</div>';});
 return {refresh:load};
}
