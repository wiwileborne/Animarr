const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Create data directory if it doesn't exist (when packaged with pkg, we need a local folder)
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(path.join(dataDir, 'animarr.sqlite'));
db.pragma('journal_mode = WAL');

// Init Tables
db.exec(`
    CREATE TABLE IF NOT EXISTS Config (
        key TEXT PRIMARY KEY,
        value TEXT
    );

    CREATE TABLE IF NOT EXISTS Dictionary (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        original_title TEXT UNIQUE NOT NULL,
        alternate_titles TEXT NOT NULL, -- JSON array of titles
        source TEXT DEFAULT 'manual', -- 'manual', 'anilist', 'tmdb', etc.
        tmdb_id TEXT,
        mal_id TEXT,
        anilist_id TEXT,
        imdb_id TEXT,
        tvdb_id TEXT,
        is_anime BOOLEAN,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS RegexRules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pattern TEXT NOT NULL,
        replacement TEXT NOT NULL,
        is_active BOOLEAN DEFAULT 1,
        description TEXT,
        applies_to TEXT DEFAULT 'both' -- 'both', 'sonarr', 'radarr'
    );

    CREATE TABLE IF NOT EXISTS OutputRegexRules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pattern TEXT NOT NULL,
        replacement TEXT NOT NULL,
        is_active BOOLEAN DEFAULT 1,
        description TEXT,
        applies_to TEXT DEFAULT 'both' -- 'both', 'sonarr', 'radarr'
    );

    CREATE TABLE IF NOT EXISTS PersistentCache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expires_at DATETIME NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        original_query TEXT,
        cleaned_query TEXT,
        resolved_titles TEXT, -- JSON array
        action_taken TEXT,
        prowlarr_response_code INTEGER
    );

    CREATE TABLE IF NOT EXISTS OfflineAnime (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        primary_title TEXT NOT NULL,
        media_type TEXT,
        tvdb_id TEXT,
        tmdb_id TEXT,
        imdb_id TEXT,
        anilist_id TEXT,
        mal_id TEXT,
        anidb_id TEXT
    );

    CREATE TABLE IF NOT EXISTS OfflineAnimeTitles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        anime_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        normalized_title TEXT NOT NULL,
        is_primary BOOLEAN DEFAULT 0,
        FOREIGN KEY (anime_id) REFERENCES OfflineAnime(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_offline_anime_tvdb ON OfflineAnime(tvdb_id);
    CREATE INDEX IF NOT EXISTS idx_offline_anime_tmdb ON OfflineAnime(tmdb_id);
    CREATE INDEX IF NOT EXISTS idx_offline_anime_imdb ON OfflineAnime(imdb_id);
    CREATE INDEX IF NOT EXISTS idx_offline_anime_anilist ON OfflineAnime(anilist_id);
    CREATE INDEX IF NOT EXISTS idx_offline_anime_mal ON OfflineAnime(mal_id);
    CREATE INDEX IF NOT EXISTS idx_offline_titles_norm ON OfflineAnimeTitles(normalized_title);
    CREATE INDEX IF NOT EXISTS idx_offline_titles_anime ON OfflineAnimeTitles(anime_id);
`);

// Insert default regex rules if the table is empty
const regexCount = db.prepare('SELECT COUNT(*) as count FROM RegexRules').get();
if (regexCount.count === 0) {
    const insertRegex = db.prepare('INSERT INTO RegexRules (pattern, replacement, description, applies_to) VALUES (?, ?, ?, ?)');
    // Rules for Radarr (Movies)
    insertRegex.run('\\s*\\(?\\d{4}\\)?', '', 'Supprimer l\'année du titre (ex: 2016)', 'radarr');
    insertRegex.run('[\\.\\!\\?\\:\\;\\-\\_\\(\\)\\[\\]]', '', 'Nettoyer la ponctuation (sans casser les langues étrangères)', 'radarr');
    insertRegex.run('\\b(The Movie|Movie|The Movies|Movies)\\b', '', 'Supprimer les mentions "Movie" ou "Movies"', 'radarr');
    
    // Global Rules
    insertRegex.run('s\\d+e\\d+', '', 'Supprimer les identifiants saison/épisode (ex: s01e01)', 'both');
}

module.exports = db;
