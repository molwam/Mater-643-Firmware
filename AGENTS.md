# Guitar Router – Projekt-Gedächtnis

**Frontend** (Tooling, Lint/Format, Styling, UI-Anforderungen): siehe [`frontend/AGENTS.md`](frontend/AGENTS.md).

## Ziel / Kernidee

Das Projektgerät („Mother“, Arbeitstitel; später anderer Name) dient als programmierbarer **Analog-Routing-Switcher** für Gitarren-/Amp-/FX-Signalpfade. Es verarbeitet **keine Signalverarbeitung**, sondern schaltet analoge Wege (Relais) um, inkl. Amp-/FX-Loop Verkettung und Lautsprecher-Auswahl.

## Signal-Hardware Modell

### Mother Analog Buchsen (Erkennung: Klinke gesteckt ja/nein)

- **2x** Gitarren-Input
- **6x** Amp-Bausteine pro Amp:
  - `Amp signal out` -> Amp input
  - `Amp fx loop out` -> FX loop input des Amps (falls Amp hat)
  - `Amp fx loop in` -> FX loop output des Amps (falls Amp hat)
  - `Amp Speaker in` -> Speaker-Ausgang / Poweramp Output des Amps
- **2x** Ext FX Loop:
  - `Ext fx loop out` -> Input des Loops
  - `Ext fx loop in` -> Output des Loops
- **4x** Speaker:
  - `Speaker out` — Mother sendet das Signal des Poweramps an die angeschlossenen Boxen; welche Boxen tatsächlich im Routing hängen, wählt der User.

### Buchsen-Erkennung (kontinuierlich)

- Mother prüft **laufend**, ob an den relevanten Buchsen eine Klinke **gesteckt** oder **gezogen** wurde, und reagiert sofort in Software/UI/Routing-Logik.
- **Gesteckt:** Impedanz (und ggf. weitere Bestätigung) muss vom User **abgefragt und bestätigt** werden, bevor dieser Amp- oder Speaker-Slot nutzbar ist.
- **Gezogen:** Der zugehörige **Poweramp- bzw. Speaker-Slot** ist **nicht mehr verfügbar** (kein Routing darauf); gespeicherte Impedanz-/Bestätigungsdaten für diesen Steckplatz gelten als **ungültig**, bis wieder gesteckt und neu bestätigt.
- UI soll sich an den Steckzustand anpassen (wie zuvor), zusätzlich mit klaren Zuständen „Stecker da, Impedanz offen“ vs. „bestätigt, nutzbar“.

### Kanal-Konzept (bis zu 3 Kanäle)

Ein Kanal definiert die verwendeten Geräte/Ausgänge und schaltet sie **in Reihe** zu einer Signal-Kette:

- welches Gitarren-Input-Signal (aus 2 Inputs)
- welcher **Preamp** (optional) → *Preamp-Rolle nur möglich wenn Amp FX Loop vorhanden*
- welcher **Ext FX Loop** (optional)
- welcher **Poweramp** → default: „passender zum Preamp“; sonst explizit wählbar
- welcher **Lautsprecher** (Basis-UI: bis 4 Speaker)

**Exklusivität-Regel:**

- Ein Gerät (Amp Preamp, Amp Poweramp, Ext FX Loop, Speaker) darf **nicht gleichzeitig** in einem anderen Kanal verwendet werden.
- **Ausnahme:** Jeder Kanal darf frei wählen, welches Gitarren-Input-Signal er nimmt. Dieses wird intern analog gepuffert/geteilt (ohne digitale Verarbeitung).

### Sonderfall: Amp ohne FX Loop

- Wenn ein Verstärker **keinen FX Loop** hat: er ist **nur** als „Power Amp“ wählbar, nicht als „Preamp“.

### Mute vor / während Relais-Umschaltung

- Jeder **`Amp signal out`** und jeder **`Amp fx loop out`** kann per Relais auf **Masse gemuted** werden.
- **Bevor irgendwelche Routing-Relais geändert werden** (jede Form von „Switch“): alle diese Ausgänge werden **gemuted**; danach erfolgt die eigentliche Umschaltung, anschließend kontrolliertes **Unmute** (Reihenfolge im Daemon festlegen, ggf. kurze Verzögerung gegen Klicken).

## Amp-/Load Steuerung

- Alle Amp-Netzstecker hängen an Mother, Mother kann Amps **ein/aus** schalten.
- Wenn ein Amp in einem Kanal verwendet wird (Preamp oder Poweramp), wird er im **Auto-Modus** entsprechend eingeschaltet.
- Optional/Override (User gesteuert):
  - Es ist möglich, einzelne oder alle Amps **dauerhaft an** zu lassen (Forced On).
  - **„dauerhaft aus“ ist nicht sinnvoll** und damit kein Funktionsumfang.

## Impedanz (4/8/16 Ohm) – Sicherheitsanforderung

- **Impedanzauswahl in Software** (UI), keine Hardware-Wahlschalter an der Rückseite (aktuelle Tendenz des Users).
- Ein **Poweramp** bzw. **Speaker** darf **nur** verwendet werden, wenn der User die zugehörige Impedanz (4/8/16) für **diesen Steckplatz** explizit **bestätigt** hat (und Stecker erkannt ist).
- Ohne bestätigte Impedanz: Slot **gesperrt** — kein Routing, keine gefährliche Annahme.
- Nach **Kabel ziehen:** siehe „Buchsen-Erkennung“ — Slot unverfügbar, Bestätigung erlischt bis erneutes Stecken + erneute Bestätigung.

### Lastmodell: Speaker nur parallel

- Mehrere Speaker, die in einem Kanal aktiv sind, werden **parallel** angenommen.
- Validierungsregel: Die **Amp-Impedanz darf nicht unterschritten werden**.
  - D.h. die äquivalente Lastimpedanz `Req` für die aktivierten Speaker muss gelten: `Req >= Amp_ohm_class`.
- Zusätzlich gibt es eine UI-Option, wie viel „Toleranz“ der User erlaubt.
  - Definition: `Req` muss **innerhalb X% über dem Nennwert** liegen, d.h.
    - harte Untergrenze bleibt: `Req >= Amp_ohm_class`
    - obere Grenze: `Req <= Amp_ohm_class * (1 + X/100)`
  - Wichtig: Wenn ein Amp z.B. für `8 Ohm` klassifiziert ist und `X=10`, dann ist `Req` erlaubt für `>= 8` und `<= 8.8`.

## Software Architektur – bewusste Design-Entscheidung

### SQLite als Single Source of Truth (Persistenz)

- SQLite speichert:
  - aktuelle Routing-/„Desired“-Intention (aus API/UI)
  - den „Applied“-Zustand (vom Daemon nach erfolgreichem Relais-Update)
  - Presets (als JSON-Snapshots o.ä.)
  - außerdem Jack-Stecker-Erkennung (vom Daemon)

### Daemon + API (zwei Prozesse)

- **Daemon**: Hardware-Schleife (Relais/Inputs lesen). Liest `desired`, setzt Relais, schreibt `applied`.
  - Zusätzlich: **Sequenzen** — zuerst **Mute aller Amp signal out / Amp fx loop out**, dann Routing-Relais, dann Unmute; dazu Safe-on-boot, Dummy-Load pro Amp, **make-before-break** beim Speaker-Routing (Zustandsmaschine / mehrstufige `desired`-Phasen, bis `applied` nachzieht).
  - Kontinuierliche **Jack-Erkennung** → DB/UI-Events (Stecker rein/raus, Impedanz-Pflicht, Sperre).
- **API**: FastAPI für REST + WebSocket. Schreibt `desired` (z.B. Relaiswahlen), liest State für UI.

### Timing / Verzögerungen (Mute, Warmup, Pop-Schutz)

- Konkrete Zeiten (z.B. wie lange nach Mute gewartet wird, bevor Routing-Relais schalten; Unmute-Verzögerung; ggf. Amp-Warmup) werden **erst am Prototypen** ermittelt.
- Im Code sollen sie **zentral als Konstanten** (eine Datei / ein Modul, z.B. `guitar_router/timing.py` oder Config-Block im Daemon) abgelegt werden, damit sie **ohne Logik-Änderung** anpassbar sind.

## Offene Punkte / verbleibende Entscheidungen

- Feature: **mehrere Speaker pro Kanal** ist gewünscht (cool). Dafür müssen Last-/Impedanzregeln klar sein.
  - Bereits entschieden: Speaker werden **nur parallel** gemappt.
- Sequenz/Interlocks (Mute vor Relaiswechsel, Power, Warmup, Pop-Schutz): **Ablauf fest**, **Millisekunden** später am Prototyp — siehe Abschnitt **Timing / Verzögerungen** (Konstanten).
- **Safe on boot**: beim Start sollen nicht verwendete Pfade sicher in einen Zustand gebracht werden, bevor Audio-Routing aktiv geschaltet wird.
- **Dummy Loads**: nicht verwendete Amps müssen an eine **Dummy Load** gekoppelt werden, damit die Poweramp-Ausgänge nicht „offen“ laufen.
  - **Entscheidung:** **pro Amp eine eigene Dummy Load** (nicht gemeinsam für mehrere Amps).
- **Make-before-break**: beim Speaker-Umschalten soll zuerst die neue Last verbunden werden, bevor die alte Last getrennt wird.
  - **Entscheidung:** **softwareseitig** umsetzen (Daemon: **Zwei-Phasen-Schaltung** — zuerst neue Verbindung schließen, danach alte öffnen; kein Verlassen auf rein mechanisches relay-internes MBB).

## Hardware-Entscheidungen / Zukunft

- PCB/Platine ist noch nicht geplant, späterer Ausbau ist vorgesehen.
