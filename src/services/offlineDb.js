const axios = require('axios');
const db = require('../database/db');
const config = require('../config');
const logger = require('./logger');

const FRIBB_URL = 'https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json';
const MANAMI_URL = 'https://github.com/manami-project/anime-offline-database/releases/latest/download/anime-offline-database-minified.json';
const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

let isSyncing = false;
let syncTimer = null;

/**
 * Normalize a title for accent-insensitive, punctuation-insensitive matching
 * while preserving Japanese/CJK characters.
 */
function normalizeTitle(str) {
    if (!str) return '';
    return String(str)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['’`]+/g, '')
        .replace(/[:\-_.,!?"()\[\]{}\/\\~+*]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Convert an ID value (scalar, array, or Fribb { tv, movie } object) into a clean trimmed string or null.
 */
function toSingleId(val) {
    if (val === null || val === undefined) return null;
    if (Array.isArray(val)) {
        for (const item of val) {
            const resolved = toSingleId(item);
            if (resolved) return resolved;
        }
        return null;
    }
    if (typeof val === 'object') {
        const candidate = val.tv ?? val.movie ?? val.id ?? Object.values(val)[0];
        return toSingleId(candidate);
    }
    const str = String(val).trim();
    return str !== '' ? str : null;
}

/**
 * Extract MAL, AniList, and AniDB IDs from Manami source URLs.
 */
function extractManamiIds(sources = []) {
    const ids = { malId: null, anilistId: null, anidbId: null };
    if (!Array.isArray(sources)) return ids;

    for (const url of sources) {
        if (typeof url !== 'string') continue;
        if (!ids.malId) {
            const m = url.match(/myanimelist\.net\/anime\/(\d+)/i);
            if (m) ids.malId = m[1];
        }
        if (!ids.anilistId) {
            const m = url.match(/anilist\.co\/anime\/(\d+)/i);
            if (m) ids.anilistId = m[1];
        }
        if (!ids.anidbId) {
            const m = url.match(/anidb\.net\/anime\/(\d+)/i);
            if (m) ids.anidbId = m[1];
        }
    }
    return ids;
}

/**
 * Check whether a title uses primarily Latin/ASCII characters.
 */
function isLatinTitle(str) {
    if (!str) return false;
    const latinMatches = str.match(/[A-Za-z0-9]/g);
    if (!latinMatches) return false;
    return latinMatches.length / str.length >= 0.4;
}

function getConfigValue(key) {
    try {
        const row = db.prepare('SELECT value FROM Config WHERE key = ?').get(key);
        return row ? row.value : null;
    } catch (e) {
        return null;
    }
}

function setConfigValue(key, value) {
    db.prepare('INSERT OR REPLACE INTO Config (key, value) VALUES (?, ?)').run(key, String(value));
}

/**
 * Download and index Fribb/anime-lists + manami-project/anime-offline-database into SQLite.
 */
async function syncOfflineDb(force = false) {
    if (isSyncing) {
        return { skipped: true, reason: 'Sync already in progress' };
    }

    if (!force) {
        const lastSync = getConfigValue('OFFLINE_DB_LAST_SYNC');
        const countRow = db.prepare('SELECT COUNT(*) as count FROM OfflineAnime').get();
        if (lastSync && countRow && countRow.count > 0) {
            const elapsed = Date.now() - new Date(lastSync).getTime();
            if (!Number.isNaN(elapsed) && elapsed < SYNC_INTERVAL_MS) {
                return { skipped: true, reason: 'Recently synced' };
            }
        }
    }

    isSyncing = true;
    logger.info('[OfflineDB] Starting sync from Fribb + Manami...');

    try {
        const httpOpts = {
            timeout: 60000,
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
            headers: { 'User-Agent': 'Animarr/1.3' }
        };

        const [fribbRes, manamiRes] = await Promise.all([
            axios.get(FRIBB_URL, httpOpts),
            axios.get(MANAMI_URL, httpOpts)
        ]);

        const fribbList = Array.isArray(fribbRes.data) ? fribbRes.data : [];
        const manamiData = Array.isArray(manamiRes.data?.data) ? manamiRes.data.data : [];

        if (fribbList.length === 0 || manamiData.length === 0) {
            throw new Error(`Invalid dataset sizes (Fribb: ${fribbList.length}, Manami: ${manamiData.length})`);
        }

        // Build fast lookup maps from Fribb
        const fribbByAnidb = new Map();
        const fribbByAnilist = new Map();
        const fribbByMal = new Map();

        for (const item of fribbList) {
            const anidb = toSingleId(item.anidb_id);
            const anilist = toSingleId(item.anilist_id);
            const mal = toSingleId(item.mal_id);
            if (anidb && !fribbByAnidb.has(anidb)) fribbByAnidb.set(anidb, item);
            if (anilist && !fribbByAnilist.has(anilist)) fribbByAnilist.set(anilist, item);
            if (mal && !fribbByMal.has(mal)) fribbByMal.set(mal, item);
        }

        const deleteTitlesStmt = db.prepare('DELETE FROM OfflineAnimeTitles');
        const deleteAnimeStmt = db.prepare('DELETE FROM OfflineAnime');
        const insertAnimeStmt = db.prepare(`
            INSERT INTO OfflineAnime (primary_title, media_type, tvdb_id, tmdb_id, imdb_id, anilist_id, mal_id, anidb_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertTitleStmt = db.prepare(`
            INSERT INTO OfflineAnimeTitles (anime_id, title, normalized_title, is_primary)
            VALUES (?, ?, ?, ?)
        `);

        let animeCount = 0;
        let titleCount = 0;

        const runTransaction = db.transaction(() => {
            deleteTitlesStmt.run();
            deleteAnimeStmt.run();

            for (const entry of manamiData) {
                if (!entry || !entry.title) continue;

                const manamiIds = extractManamiIds(entry.sources);
                const fribbMatch =
                    (manamiIds.anidbId && fribbByAnidb.get(manamiIds.anidbId)) ||
                    (manamiIds.anilistId && fribbByAnilist.get(manamiIds.anilistId)) ||
                    (manamiIds.malId && fribbByMal.get(manamiIds.malId)) ||
                    null;

                const tvdbId = fribbMatch ? toSingleId(fribbMatch.tvdb_id) : null;
                const tmdbId = fribbMatch ? toSingleId(fribbMatch.themoviedb_id) : null;
                const imdbId = fribbMatch ? toSingleId(fribbMatch.imdb_id) : null;
                const anilistId = manamiIds.anilistId || (fribbMatch ? toSingleId(fribbMatch.anilist_id) : null);
                const malId = manamiIds.malId || (fribbMatch ? toSingleId(fribbMatch.mal_id) : null);
                const anidbId = manamiIds.anidbId || (fribbMatch ? toSingleId(fribbMatch.anidb_id) : null);
                const mediaType = entry.type ? String(entry.type).toUpperCase() : 'UNKNOWN';

                const info = insertAnimeStmt.run(
                    entry.title,
                    mediaType,
                    tvdbId,
                    tmdbId,
                    imdbId,
                    anilistId,
                    malId,
                    anidbId
                );
                const animeId = info.lastInsertRowid;
                animeCount++;

                const seenNorms = new Set();
                const rawTitles = [entry.title, ...(Array.isArray(entry.synonyms) ? entry.synonyms : [])];

                for (let idx = 0; idx < rawTitles.length; idx++) {
                    const raw = rawTitles[idx];
                    if (typeof raw !== 'string') continue;
                    const trimmed = raw.trim();
                    if (!trimmed) continue;
                    const norm = normalizeTitle(trimmed);
                    if (!norm || seenNorms.has(norm)) continue;
                    seenNorms.add(norm);

                    insertTitleStmt.run(animeId, trimmed, norm, idx === 0 ? 1 : 0);
                    titleCount++;
                }
            }
        });

        runTransaction();

        const nowIso = new Date().toISOString();
        setConfigValue('OFFLINE_DB_LAST_SYNC', nowIso);
        setConfigValue('OFFLINE_DB_ANIME_COUNT', animeCount);
        setConfigValue('OFFLINE_DB_TITLE_COUNT', titleCount);
        setConfigValue('OFFLINE_DB_LAST_ERROR', '');

        logger.info(`[OfflineDB] Sync complete: ${animeCount} anime, ${titleCount} normalized titles.`);
        return { success: true, animeCount, titleCount, lastSync: nowIso };
    } catch (err) {
        const msg = err.message || 'Unknown sync error';
        logger.error('[OfflineDB] Sync failed:', msg);
        try {
            setConfigValue('OFFLINE_DB_LAST_ERROR', msg);
        } catch (e) {}
        throw err;
    } finally {
        isSyncing = false;
    }
}

/**
 * Format an OfflineAnime row + its titles into apiFetcher-compatible entries.
 */
function buildEntriesForAnime(animeRow, titleRows) {
    const uniqueTitles = [];
    const seen = new Set();

    for (const row of titleRows) {
        const t = row.title;
        if (!t) continue;
        const key = t.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        let langPriority = 3;
        if (row.is_primary && isLatinTitle(t)) langPriority = 1;
        else if (isLatinTitle(t)) langPriority = 2;

        uniqueTitles.push({ title: t, langPriority, isPrimary: !!row.is_primary });
    }

    uniqueTitles.sort((a, b) => a.langPriority - b.langPriority);

    const allTitleStrings = uniqueTitles.map(u => u.title);
    const ids = {
        tvdbId: animeRow.tvdb_id || undefined,
        tmdbId: animeRow.tmdb_id || undefined,
        imdbId: animeRow.imdb_id || undefined,
        anilistId: animeRow.anilist_id || undefined,
        malId: animeRow.mal_id || undefined,
        anidbId: animeRow.anidb_id || undefined
    };

    return uniqueTitles.map(u => ({
        title: u.title,
        alternate_titles: allTitleStrings.filter(ot => ot !== u.title),
        source: 'OfflineDB',
        sourceCount: 2,
        ids,
        is_anime: true,
        langPriority: u.langPriority
    }));
}

/**
 * Lookup anime titles by external IDs (tvdbid, tmdbid, imdbid, anilistid, malid).
 */
function lookupByIds({ tvdbid, tmdbid, imdbid, anilistid, malid } = {}) {
    const conditions = [];
    const params = [];

    if (tvdbid) {
        conditions.push('tvdb_id = ?');
        params.push(String(tvdbid).trim());
    }
    if (tmdbid) {
        conditions.push('tmdb_id = ?');
        params.push(String(tmdbid).trim());
    }
    if (imdbid) {
        const cleanImdb = String(imdbid).trim();
        const withTt = cleanImdb.startsWith('tt') ? cleanImdb : `tt${cleanImdb}`;
        conditions.push('(imdb_id = ? OR imdb_id = ?)');
        params.push(cleanImdb, withTt);
    }
    if (anilistid) {
        conditions.push('anilist_id = ?');
        params.push(String(anilistid).trim());
    }
    if (malid) {
        conditions.push('mal_id = ?');
        params.push(String(malid).trim());
    }

    if (conditions.length === 0) return [];

    try {
        const animeRows = db.prepare(`SELECT * FROM OfflineAnime WHERE ${conditions.join(' OR ')} LIMIT 5`).all(...params);
        if (!animeRows || animeRows.length === 0) return [];

        const titleStmt = db.prepare('SELECT title, is_primary FROM OfflineAnimeTitles WHERE anime_id = ?');
        const results = [];
        for (const anime of animeRows) {
            const titles = titleStmt.all(anime.id);
            results.push(...buildEntriesForAnime(anime, titles));
        }

        // Deduplicate across multiple seasons sharing the same tvdb_id
        const deduped = new Map();
        for (const item of results) {
            const key = item.title.toLowerCase();
            if (!deduped.has(key) || item.langPriority < deduped.get(key).langPriority) {
                deduped.set(key, item);
            }
        }
        return Array.from(deduped.values()).sort((a, b) => a.langPriority - b.langPriority);
    } catch (e) {
        logger.error('[OfflineDB] lookupByIds error:', e.message);
        return [];
    }
}

/**
 * Lookup anime titles by text query (exact normalized match).
 */
function lookupTitlesByQuery(query) {
    const norm = normalizeTitle(query);
    if (!norm || norm.length < 2) return [];

    try {
        const matchedAnime = db.prepare(`
            SELECT DISTINCT a.*
            FROM OfflineAnimeTitles t
            JOIN OfflineAnime a ON a.id = t.anime_id
            WHERE t.normalized_title = ?
            ORDER BY
                (CASE WHEN a.tvdb_id IS NOT NULL OR a.tmdb_id IS NOT NULL THEN 0 ELSE 1 END),
                t.is_primary DESC,
                a.id ASC
            LIMIT 5
        `).all(norm);

        if (!matchedAnime || matchedAnime.length === 0) return [];

        const titleStmt = db.prepare('SELECT title, is_primary FROM OfflineAnimeTitles WHERE anime_id = ?');
        const results = [];
        for (const anime of matchedAnime) {
            const titles = titleStmt.all(anime.id);
            results.push(...buildEntriesForAnime(anime, titles));
        }

        const deduped = new Map();
        for (const item of results) {
            const key = item.title.toLowerCase();
            if (!deduped.has(key) || item.langPriority < deduped.get(key).langPriority) {
                deduped.set(key, item);
            }
        }
        return Array.from(deduped.values()).sort((a, b) => a.langPriority - b.langPriority);
    } catch (e) {
        logger.error('[OfflineDB] lookupTitlesByQuery error:', e.message);
        return [];
    }
}

/**
 * Strict lookup for RSS ID injection.
 * Returns null if no match or if matched entries disagree on the target ID (ambiguity guard).
 */
function lookupBestMatchForRss(cleanTitle, mediaTypeHint = null) {
    const norm = normalizeTitle(cleanTitle);
    if (!norm || norm.length < 3) return null;

    try {
        let rows = db.prepare(`
            SELECT DISTINCT a.id, a.primary_title, a.media_type, a.tvdb_id, a.tmdb_id, a.imdb_id, a.anilist_id, a.mal_id
            FROM OfflineAnimeTitles t
            JOIN OfflineAnime a ON a.id = t.anime_id
            WHERE t.normalized_title = ?
        `).all(norm);

        if (!rows || rows.length === 0) return null;

        // Filter by mediaTypeHint if available and it yields results
        if (mediaTypeHint === 'MOVIE') {
            const movieRows = rows.filter(r => r.media_type === 'MOVIE');
            if (movieRows.length > 0) rows = movieRows;
        } else if (mediaTypeHint === 'TV') {
            const tvRows = rows.filter(r => r.media_type !== 'MOVIE');
            if (tvRows.length > 0) rows = tvRows;
        }

        // Ambiguity guard
        if (mediaTypeHint === 'MOVIE') {
            const tmdbIds = new Set(rows.map(r => r.tmdb_id).filter(Boolean));
            const imdbIds = new Set(rows.map(r => r.imdb_id).filter(Boolean));
            if (tmdbIds.size > 1 || imdbIds.size > 1) return null;
        } else if (mediaTypeHint === 'TV') {
            const tvdbIds = new Set(rows.map(r => r.tvdb_id).filter(Boolean));
            if (tvdbIds.size > 1) return null;
        } else {
            const tvdbIds = new Set(rows.map(r => r.tvdb_id).filter(Boolean));
            const tmdbIds = new Set(rows.map(r => r.tmdb_id).filter(Boolean));
            if (tvdbIds.size > 1 || tmdbIds.size > 1) return null;
        }

        // Pick first row that has at least one useful external ID
        const best = rows.find(r => r.tvdb_id || r.tmdb_id || r.imdb_id);
        if (!best) return null;

        return {
            title: best.primary_title,
            ids: {
                tvdbId: best.tvdb_id || null,
                tmdbId: best.tmdb_id || null,
                imdbId: best.imdb_id || null,
                anilistId: best.anilist_id || null,
                malId: best.mal_id || null
            }
        };
    } catch (e) {
        logger.error('[OfflineDB] lookupBestMatchForRss error:', e.message);
        return null;
    }
}

function getStatus() {
    const conf = config.getConfig();
    let animeCount = 0;
    let titleCount = 0;
    try {
        animeCount = db.prepare('SELECT COUNT(*) as count FROM OfflineAnime').get().count || 0;
        titleCount = db.prepare('SELECT COUNT(*) as count FROM OfflineAnimeTitles').get().count || 0;
    } catch (e) {}

    return {
        enabled: conf.ENABLE_OFFLINE_DB === 'true',
        isSyncing,
        lastSync: getConfigValue('OFFLINE_DB_LAST_SYNC') || null,
        animeCount,
        titleCount,
        lastError: getConfigValue('OFFLINE_DB_LAST_ERROR') || ''
    };
}

function scheduleAutoSync() {
    const conf = config.getConfig();
    if (conf.ENABLE_OFFLINE_DB !== 'true') {
        logger.info('[OfflineDB] Auto-sync disabled by configuration.');
        return;
    }

    setTimeout(() => {
        const currentConf = config.getConfig();
        if (currentConf.ENABLE_OFFLINE_DB === 'true') {
            syncOfflineDb(false).catch(() => {});
        }
    }, 3000);

    if (syncTimer) clearInterval(syncTimer);
    syncTimer = setInterval(() => {
        const currentConf = config.getConfig();
        if (currentConf.ENABLE_OFFLINE_DB === 'true') {
            syncOfflineDb(false).catch(() => {});
        }
    }, CHECK_INTERVAL_MS);
}

module.exports = {
    normalizeTitle,
    syncOfflineDb,
    lookupByIds,
    lookupTitlesByQuery,
    lookupBestMatchForRss,
    getStatus,
    scheduleAutoSync
};
