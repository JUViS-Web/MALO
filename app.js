import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from "./supabase-config.js";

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
let tasksController = null;
let financeController = null;
let authReady = false;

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
  tasksController = null;
  financeController = null;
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
  const tasks = $("tasks-view");
  const finance = $("finance-view");
  const content = $("dashboard-content");
  const oldPlaceholder = content.querySelector(".dashboard-placeholder");
  if (oldPlaceholder) oldPlaceholder.remove();
  home.classList.toggle("hidden", view !== "home");
  calendar.classList.toggle("hidden", view !== "calendar");
  tasks.classList.toggle("hidden", view !== "tasks");
  finance.classList.toggle("hidden", view !== "finance");

  if (view === "calendar") {
    if (previewMode || !supabase || !currentUser) {
      calendar.innerHTML = '<section class="dashboard-placeholder"><h2>Kalender-Vorschau</h2><p>Bitte melde dich mit deinem Konto an, um persönliche Termine zu laden und zu speichern.</p></section>';
      return;
    }
    if (!calendarController) {
      calendar.innerHTML = '<section class="dashboard-placeholder"><h2>Kalender wird geladen …</h2><p>Bitte einen Moment warten.</p></section>';
      try {
        const { mountCalendar } = await import("./calendar.js");
        calendarController = mountCalendar({ supabase, user: currentUser, root: calendar });
      } catch (error) {
        console.error("MALO calendar module failed:", error);
        calendar.innerHTML = '<section class="dashboard-placeholder"><h2>Kalender konnte nicht gestartet werden</h2><p>Die Anmeldung und die übrige Anwendung bleiben verfügbar. Bitte lade die Seite neu oder versuche es später erneut.</p></section>';
      }
    }
    return;
  }

  if (view === "tasks") {
    if (previewMode || !supabase || !currentUser) {
      tasks.innerHTML = '<section class="dashboard-placeholder"><h2>Aufgaben-Vorschau</h2><p>Bitte melde dich an, um Aufgaben anzulegen und zu speichern.</p></section>';
      return;
    }
    if (!tasksController) {
      tasks.innerHTML = '<section class="dashboard-placeholder"><h2>Aufgaben werden geladen …</h2><p>Bitte einen Moment warten.</p></section>';
      try {
        const { mountTasks } = await import("./tasks.js");
        tasksController = mountTasks({ supabase, user: currentUser, root: tasks });
      } catch (error) {
        console.error("MALO tasks module failed:", error);
        tasks.innerHTML = '<section class="dashboard-placeholder"><h2>Aufgaben konnten nicht gestartet werden</h2><p>Bitte lade die Seite neu oder versuche es später erneut.</p></section>';
      }
    }
    return;
  }

  if (view === "finance") {
    if (previewMode || !supabase || !currentUser) {
      finance.innerHTML = '<section class="dashboard-placeholder"><h2>Finanzen-Vorschau</h2><p>Bitte melde dich an, um Konten und Buchungen sicher zu speichern.</p></section>';
      return;
    }
    if (!financeController) {
      finance.innerHTML = '<section class="dashboard-placeholder"><h2>Finanzen werden geladen …</h2><p>Bitte einen Moment warten.</p></section>';
      try {
        const { mountFinance } = await import("./finance.js?v=20261229-3");
        financeController = mountFinance({ supabase, user: currentUser, root: finance });
      } catch (error) {
        console.error("MALO finance module failed:", error);
        finance.innerHTML = '<section class="dashboard-placeholder"><h2>Finanzen konnten nicht gestartet werden</h2><p>Bitte lade die Seite neu oder versuche es später erneut.</p></section>';
      }
    }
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

// Alle Oberflächen-Ereignisse werden registriert, bevor Supabase initialisiert wird.
document.querySelectorAll("[data-view]").forEach(el => {
  el.addEventListener("click", () => showView(el.dataset.view));
});

$("toggle-password").addEventListener("click", () => {
  const input = $("password");
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  $("toggle-password").textContent = visible ? "Verbergen" : "Anzeigen";
});

$("forgot-password").addEventListener("click", () => setMode("reset"));
previewButton.addEventListener("click", () => showDashboard(null, true));

$("notifications-button").addEventListener("click", () => {
  alert("Das Benachrichtigungszentrum wird in einem späteren Entwicklungsschritt aktiviert.");
});

$("user-menu").addEventListener("click", async () => {
  if (previewMode) { showAuth(); return; }
  if (supabase && confirm("Möchtest du dich von MALO abmelden?")) {
    const { error } = await supabase.auth.signOut();
    if (error) setMessage(error.message);
  }
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("");

  if (!supabase || !authReady) {
    setMessage("Die Anmeldung wird gerade vorbereitet. Bitte warte einen Moment und versuche es erneut.");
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
        email,
        password,
        options: {
          data: { display_name: displayName },
          emailRedirectTo: window.location.origin + window.location.pathname
        }
      });
      if (error) throw error;
      if (data.session) showDashboard(data.user);
      else setMessage("Konto angelegt. Bitte bestätige deine E-Mail-Adresse über den zugesendeten Link.", "success");
    } else if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      if (error) throw error;
      setMessage("Wenn ein Konto zu dieser Adresse existiert, wurde ein Link zum Zurücksetzen versendet.", "success");
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) showDashboard(data.user);
    }
  } catch (error) {
    setMessage(error?.message || "Das hat leider nicht funktioniert. Bitte versuche es erneut.");
  } finally {
    submitButton.disabled = false;
    submitLabel.textContent = mode === "signup" ? "Konto erstellen" : mode === "reset" ? "Link senden" : "Anmelden";
  }
});

async function initializeSupabase() {
  if (!isSupabaseConfigured) {
    setMessage("Die Supabase-Verbindung ist noch nicht eingerichtet. Bitte prüfe die Projekt-URL und den öffentlichen Schlüssel.");
    return;
  }

  try {
    // Load Supabase only after all UI listeners are active. A CDN failure must not disable the app shell.
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    authReady = true;

    supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) showDashboard(session.user);
      else if (event === "SIGNED_OUT" && !previewMode) showAuth();
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (data?.session?.user) showDashboard(data.session.user);
    }).catch(error => {
      console.error("MALO session initialization:", error);
      setMessage("Deine Sitzung konnte nicht geladen werden. Du kannst dich trotzdem erneut anmelden.");
    });
  } catch (error) {
    console.error("MALO Supabase initialization:", error);
    authReady = false;
    setMessage("MALO konnte die Verbindung zum Anmeldedienst nicht starten: " + (error?.message || "Unbekannter Fehler"));
  }
}

setMode("login");
initializeSupabase().catch(error => {
  console.error("MALO auth bootstrap:", error);
  authReady = false;
  setMessage("Der Anmeldedienst ist momentan nicht erreichbar. Die Oberfläche bleibt trotzdem bedienbar.");
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(error => {
      console.warn("MALO Service Worker:", error);
    });
  });
}
