# MALO – Mein Alltag

**Damit mein Alltag läuft.**

MALO ist eine persönliche, plattformübergreifende Alltags-PWA. Die Anwendung wird für iPhone, iPad, Mac und Windows responsiv angepasst.

## Aktueller Entwicklungsstand

- Anmelde- und Registrierungsoberfläche
- Passwort-zurücksetzen-Anfrage
- Dashboard-Grundlayout
- Mobile Floating Tab Bar
- Desktop-Seitenleiste
- Liquid-Glass-inspirierte Oberflächenelemente
- PWA-Manifest und initialer Service Worker
- Supabase Auth vorbereitet

## Supabase verbinden

1. Öffne `supabase-config.js`.
2. Trage die Supabase Project URL ein.
3. Trage den öffentlichen anon-/publishable-Key ein.
4. Aktiviere in Supabase Authentication die gewünschte E-Mail-Bestätigung und richte die erlaubten Redirect-URLs ein.

**Wichtig:** Niemals den `service_role`- oder einen anderen geheimen Schlüssel in dieses öffentliche Repository eintragen. Für die Browser-App ist ausschließlich der öffentliche anon-/publishable-Key vorgesehen. Datenbanktabellen benötigen zusätzlich passende Row-Level-Security-Policies.

## Veröffentlichung

Das Repository ist für GitHub Pages vorbereitet. In GitHub unter **Settings → Pages** als Quelle den Branch `main` und den Ordner `/ (root)` auswählen, falls Pages noch nicht veröffentlicht.

## Hinweis

Die Vorschau des Dashboards enthält noch keine echten Kalender-, Aufgaben- oder Finanzdaten. Diese Module und die zugehörigen Datenbanktabellen werden in den nächsten Entwicklungsphasen ergänzt.
