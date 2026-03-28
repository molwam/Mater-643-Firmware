PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

-- -----------------------------------------------------------------------
-- Device slots (persistent config: name, impedance confirmation)
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS amp (
    slot          INTEGER PRIMARY KEY CHECK (slot >= 0 AND slot < 6),
    name          TEXT    NOT NULL DEFAULT '',
    ohm_class     INTEGER CHECK (ohm_class IN (4, 8, 16)),
    ohm_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (ohm_confirmed IN (0, 1)),
    power_mode    TEXT    NOT NULL DEFAULT 'auto' CHECK (power_mode IN ('auto', 'forced_on'))
);

CREATE TABLE IF NOT EXISTS speaker (
    slot          INTEGER PRIMARY KEY CHECK (slot >= 0 AND slot < 4),
    name          TEXT    NOT NULL DEFAULT '',
    ohm_class     INTEGER CHECK (ohm_class IN (4, 8, 16)),
    ohm_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (ohm_confirmed IN (0, 1))
);

CREATE TABLE IF NOT EXISTS ext_fx_loop (
    slot INTEGER PRIMARY KEY CHECK (slot >= 0 AND slot < 2),
    name TEXT    NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS guitar_input (
    slot INTEGER PRIMARY KEY CHECK (slot >= 0 AND slot < 2),
    name TEXT    NOT NULL DEFAULT ''
);

-- -----------------------------------------------------------------------
-- Jack / plug detection (daemon writes; API reads for UI)
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS jack (
    id          TEXT    PRIMARY KEY,
    device_kind TEXT    NOT NULL,
    device_slot INTEGER NOT NULL,
    jack_type   TEXT    NOT NULL,
    plugged     INTEGER NOT NULL DEFAULT 0 CHECK (plugged IN (0, 1)),
    updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------------
-- Channel configuration (API writes desired routing)
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS channel (
    id                INTEGER PRIMARY KEY CHECK (id >= 0 AND id < 3),
    enabled           INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
    guitar_input_slot INTEGER,
    preamp_amp_slot   INTEGER,
    ext_fx_loop_slot  INTEGER,
    poweramp_amp_slot INTEGER,
    FOREIGN KEY (guitar_input_slot) REFERENCES guitar_input(slot),
    FOREIGN KEY (preamp_amp_slot)   REFERENCES amp(slot),
    FOREIGN KEY (ext_fx_loop_slot)  REFERENCES ext_fx_loop(slot),
    FOREIGN KEY (poweramp_amp_slot) REFERENCES amp(slot)
);

CREATE TABLE IF NOT EXISTS channel_speaker (
    channel_id   INTEGER NOT NULL,
    speaker_slot INTEGER NOT NULL,
    PRIMARY KEY (channel_id, speaker_slot),
    FOREIGN KEY (channel_id)   REFERENCES channel(id),
    FOREIGN KEY (speaker_slot) REFERENCES speaker(slot)
);

-- -----------------------------------------------------------------------
-- Presets (snapshots of channel configs)
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS preset (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL UNIQUE,
    data       TEXT    NOT NULL,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------------
-- App-wide settings (tolerance %, etc.)
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS setting (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
