import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from "./supabase-config.js";
import { mountCalendar } from "./calendar.js";

const $ = (id) => document.getElementById(id);
const authScreen = $("auth-screen");
const dashboardScreen = $("dashboard-screen");
const authForm = $("auth-form");
const formMessage = $("form-message");
const submitButton = $("submit-auth");
const submitLabel = $("submit-label");
const previewButton = $("preview-dashboard");
let mode = "login";
let supabase = null;
let previewMode = false;
let currentUser = null;
let calendarController = null;

if (isSupabaseConfigured) {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const { data: { session } } = await supabase.auth.getSession();
  if (session) showDashboard(session.user);
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) showDashboard(session.user);
    else if (!previewMode) showAuth();
  });
}

function setMessage(message, type = "error") {
  formMessage.textContent = message;
  formMessage.className = "form-message" + (type === "success" ? " success" : "");
}
function setMode(nextMode) {
  mode = nextMode;
  formMessage.textContent = "";
  const signup = mode === "signup";
  const reset = mode === "reset";
  $("auth-eyebrow").textContent = signup ? "DEIN MALO-KONTO" : reset ? "PASSWORT ZURÜCKSETZEN" : "WILLKOMMEN ZURÜCK";
  $("auth-title").textContent = signup ? "Starte mit MALO." : reset ? "Neues Passwort anfordern." : "Schön, dass du da bist.";
  $("auth-subtitle").textContent = signup ? "Erstelle dein persönliches Konto." : reset ? "Wir senden dir einen Link zum Zurücksetzen." : "Melde dich an, um zu deinem Alltag zurückzukehren.";
  $("name-field").classList.toggle("hidden", !signup);
  $("login-meta").classList.toggle("hidden", signup || reset);
  $("password").classList.toggle("hidden", reset);
  $("password").required = !reset;
  $("submit-label").textContent = signup ? "Konto erstellen" : reset ? "Link senden" : "Anmelden";
  $("auth-switch").innerHTML = signup
    ? 'Du hast schon ein Konto? <button type="button" class="text-button" id="switch-mode">Anmelden</button>'
    : reset
      ? '<button type="button" class="text-button" id="switch-mode">Zurück zur Anmeldung</button>'
      : 'Noch kein Konto? <button type="button" class="text-button" id="switch-mode">Konto erstellen</button>';
  $("switch-mode").addEventListener("click", () => setMode(signup || reset ? "login" : "signup"));
  $("forgot-password").onclick = () => setMode("reset");
  $("password").autocomplete = signup ? "new-password" : "current-password";
}
function showAuth() {
  previewMode = false;
  currentUser = null;
  calendarController = null;
  dashboardScreen.classList.add("hidden");
  authScreen.classList.remove("hidden");
  setMode("login");
}
function showDashboard(user, isPreview = false) {
  previewMode = isPreview;
  currentUser = user || null;
  authScreen.classList.add("hidden");
  dashboardScreen.classList.remove("hidden");
  const metadata = user?.user_metadata || {};
  const name = metadata.display_name || user?.email?.split("@")[0] || "Mein Konto";
  const firstName = name.split(/[\s._-]/)[0];
  $("sidebar-name").textContent = name;
  $("top-name").textContent = name;
  $("sidebar-avatar").textContent = firstName.charAt(0).toUpperCase() || "M";
  $("top-avatar").textContent = firstName.charAt(0).toUpperCase() || "M";
  const hour = new Date().getHours();
  $("greeting").textContent = (hour < 11 ? "Guten Morgen" : hour < 18 ? "Guten Tag" : "Guten Abend") + (isPreview ? "." : ", " + firstName + ".");
  $("today-date").textContent = new Intl.DateTimeFormat("de-DE", { weekday:"short", day:"2-digit", month:"long" }).format(new Date());
  $("today-label").textContent = new Intl.DateTimeFormat("de-DE", { weekday:"long", day:"2-digit", month:"long" }).format(new Date()).toUpperCase();
  $("preview-notice").classList.toggle("hidden", !isPreview);
}
async function showView(view) {
  const labels = { home:"Übersicht", calendar:"Kalender", tasks:"Aufgaben", finance:"Finanzen", more:"Mehr", settings:"Einstellungen" };
  $("current-section").textContent = labels[view] || "Übersicht";
  document.querySelectorAll("[data-view]").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  const home = $("home-view");
  const calendar = $("calendar-view");
  const content = $("dashboard-content");
  const oldPlaceholder = content.querySelector(".dashboard-placeholder");
  if (oldPlaceholder) oldPlaceholder.remove();
  home.classList.toggle("hidden", view !== "home");
  calendar.classList.toggle("hidden", view !== "calendar");
  if (view === "calendar") {
    if (previewMode || !supabase || !currentUser) {
      calendar.innerHTML = '<section class="dashboard-placeholder"><h2>Kalender-Vorschau</h2><p>Bitte melde dich mit deinem Konto an, um persönliche Termine zu laden und zu speichern.</p></section>';
      return;
    }
    if (!calendarController) calendarController = mountCalendar({ supabase, user: currentUser, root: calendar });
    return;
  }
  if (view !== "home") {
    const placeholder = document.createElement("section");
    placeholder.className = "dashboard-placeholder";
    const title = document.createElement("h2");
    title.textContent = labels[view] || "Bereich";
    const description = document.createElement("p");
    description.textContent = "Dieser Bereich wird im nächsten Entwicklungsschritt aufgebaut. Deine Navigation ist bereits vorbereitet.";
    placeholder.append(title, description);
    content.append(placeholder);
  }
}
document.querySelectorAll("[data-view]").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  if (view !== "home") {
    const content = $("dashboard-content");
    const previous = content.querySelector(".dashboard-placeholder");
    if (previous) previous.remove();
    const placeholder = document.createElement("section");
    placeholder.className = "dashboard-placeholder";
    const title = document.createElement("h2");
    title.textContent = labels[view] || "Bereich";
    const description = document.createElement("p");
    description.textContent = "Dieser Bereich wird im nächsten Entwicklungsschritt aufgebaut. Deine Navigation ist bereits vorbereitet.";
    placeholder.append(title, description);
    content.append(placeholder);
  } else {
    const previous = $("dashboard-content").querySelector(".dashboard-placeholder");
    if (previous) previous.remove();
  }
}
document.querySelectorAll("[data-view]").forEach(el => el.addEventListener("click", () => showView(el.dataset.view)));
setMode("login");
$("toggle-password").addEventListener("click", () => {
  const input = $("password");
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  $("toggle-password").textContent = visible ? "Verbergen" : "Anzeigen";
});
previewButton.addEventListener("click", () => showDashboard(null, true));
$("notifications-button").addEventListener("click", () => alert("Das Benachrichtigungszentrum wird in einem späteren Entwicklungsschritt aktiviert."));
$("user-menu").addEventListener("click", async () => {
  if (previewMode) { showAuth(); return; }
  if (supabase && confirm("Möchtest du dich von MALO abmelden?")) await supabase.auth.signOut();
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("");
  if (!supabase) {
    setMessage("Die Supabase-Verbindung ist noch nicht eingerichtet. Bitte zuerst Projekt-URL und öffentlichen Schlüssel in supabase-config.js eintragen.");
    return;
  }
  const email = $("email").value.trim();
  const password = $("password").value;
  submitButton.disabled = true;
  submitLabel.textContent = "Einen Moment …";
  try {
    if (mode === "signup") {
      const displayName = $("display-name").value.trim();
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { display_name: displayName }, emailRedirectTo: window.location.origin + window.location.pathname }
      });
      if (error) throw error;
      if (data.session) showDashboard(data.user);
      else setMessage("Konto angelegt. Bitte bestätige deine E-Mail-Adresse über den zugesendeten Link.", "success");
    } else if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
      if (error) throw error;
      setMessage("Wenn ein Konto zu dieser Adresse existiert, wurde ein Link zum Zurücksetzen versendet.", "success");
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) showDashboard(data.user);
    }
  } catch (error) {
    setMessage(error.message || "Das hat leider nicht funktioniert. Bitte versuche es erneut.");
  } finally {
    submitButton.disabled = false;
    submitLabel.textContent = mode === "signup" ? "Konto erstellen" : mode === "reset" ? "Link senden" : "Anmelden";
  }
});
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
}
