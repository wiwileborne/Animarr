const xml2js = require('xml2js');
const db = require('../database/db');
const config = require('../config');
const cleaner = require('./cleaner');
const releaseParser = require('./releaseParser');
const offlineDb = require('./offlineDb');
const vostfrDetector = require('./vostfrDetector');

/**
 * Lookup IDs in the user's local Dictionary table (exact case-insensitive match).
 */
function lookupDictionaryIds(cleanTitle) {
    if (!cleanTitle) return null;
    try {
        const row = db.prepare(`
            SELECT original_title, tvdb_id, tmdb_id, imdb_id, anilist_id, mal_id
            FROM Dictionary
            WHERE (original_title = ? COLLATE NOCASE
               OR EXISTS (SELECT 1 FROM json_each(alternate_titles) WHERE value = ? COLLATE NOCASE))
              AND (tvdb_id IS NOT NULL OR tmdb_id IS NOT NULL OR imdb_id IS NOT NULL)
            LIMIT 1
        `).get(cleanTitle, cleanTitle);

        if (!row) return null;
        return {
            title: row.original_title,
            ids: {
                tvdbId: row.tvdb_id || null,
                tmdbId: row.tmdb_id || null,
                imdbId: row.imdb_id || null,
                anilistId: row.anilist_id || null,
                malId: row.mal_id || null
            }
        };
    } catch (e) {
        return null;
    }
}

/**
 * Intercept and enrich a Torznab RSS XML feed:
 * - Applies OutputRegexRules to item titles (if active)
 * - Injects missing torznab:attr IDs (tvdbid, tmdbid, imdbid) from Dictionary / OfflineDB
 * - Never alters language tags (VOSTFR, VF, VFF, MULTI, etc.)
 */
async function enrichRssXml(xmlString, requesterType = 'both') {
    if (!xmlString || typeof xmlString !== 'string') {
        return { xml: xmlString, totalItems: 0, enrichedCount: 0, regexModifiedCount: 0 };
    }

    const parser = new xml2js.Parser();
    const parsed = await parser.parseStringPromise(xmlString);
    const items = parsed?.rss?.channel?.[0]?.item;

    if (!Array.isArray(items) || items.length === 0) {
        return { xml: xmlString, totalItems: 0, enrichedCount: 0, regexModifiedCount: 0 };
    }

    const conf = config.getConfig();
    const enableRssEnrichment = conf.ENABLE_RSS_ENRICHMENT === 'true';
    const enableOfflineDb = conf.ENABLE_OFFLINE_DB === 'true';
    const mediaTypeHint = requesterType === 'radarr' ? 'MOVIE' : (requesterType === 'sonarr' ? 'TV' : null);

    let enrichedCount = 0;
    let regexModifiedCount = 0;
    let vostfrTaggedCount = 0;

    if (requesterType === 'sonarr') {
        vostfrTaggedCount = await vostfrDetector.enrichItemsWithVostfr(items);
    }

    for (const item of items) {
        const originalTitle = item?.title?.[0];
        if (typeof originalTitle !== 'string' || !originalTitle.trim()) continue;

        // 1. Apply OutputRegexRules
        const transformedTitle = cleaner.applyOutputRules(originalTitle, requesterType);
        if (transformedTitle !== originalTitle) {
            item.title[0] = transformedTitle;
            regexModifiedCount++;
        }

        // 2. ID Injection
        if (!enableRssEnrichment) continue;

        const { cleanTitle } = releaseParser.parseReleaseTitle(originalTitle);
        if (!cleanTitle || cleanTitle.length < 3) continue;

        let match = lookupDictionaryIds(cleanTitle);
        if (!match && enableOfflineDb) {
            match = offlineDb.lookupBestMatchForRss(cleanTitle, mediaTypeHint);
        }

        if (!match || !match.ids) continue;

        if (!Array.isArray(item['torznab:attr'])) {
            item['torznab:attr'] = [];
        }

        const existingAttrs = new Set();
        for (const attr of item['torznab:attr']) {
            const name = attr?.$?.name;
            if (typeof name === 'string') {
                existingAttrs.add(name.toLowerCase());
            }
        }

        let addedToItem = false;
        const injectAttr = (name, value) => {
            if (!value || existingAttrs.has(name)) return;
            item['torznab:attr'].push({ $: { name, value: String(value) } });
            existingAttrs.add(name);
            addedToItem = true;
        };

        injectAttr('tvdbid', match.ids.tvdbId);
        injectAttr('tmdbid', match.ids.tmdbId);
        injectAttr('imdbid', match.ids.imdbId);

        if (addedToItem) {
            enrichedCount++;
        }
    }

    if (enrichedCount === 0 && regexModifiedCount === 0 && vostfrTaggedCount === 0) {
        return { xml: xmlString, totalItems: items.length, enrichedCount: 0, regexModifiedCount: 0 };
    }

    if (enrichedCount > 0 && parsed.rss) {
        if (!parsed.rss.$) parsed.rss.$ = {};
        if (!parsed.rss.$['xmlns:torznab']) {
            parsed.rss.$['xmlns:torznab'] = 'http://torznab.com/schemas/2015/feed';
        }
    }

    const builder = new xml2js.Builder();
    const rebuiltXml = builder.buildObject(parsed);

    return {
        xml: rebuiltXml,
        totalItems: items.length,
        enrichedCount,
        regexModifiedCount
    };
}

module.exports = {
    enrichRssXml
};
