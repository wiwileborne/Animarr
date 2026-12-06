const axios = require('axios');
const db = require('../database/db');

const VOSTFR_TAG_RE = /\b(VOST.*?FR(E|A)?|SUBFR(A|ENCH)?)\b/i;
const NYAA_URL_RE = /https?:\/\/nyaa\.si\/view\/\d+/i;
const ANIMETOSHO_URL_RE = /https?:\/\/animetosho\.net\/view\/[A-Za-z0-9._-]+/i;

const CACHE_TTL_DAYS = 30;
const FETCH_TIMEOUT_MS = 2000;

const SKIP_NON_FR_RE = /^\s*\[(SubsPlease|ASW|ANi|LoliHouse|EMBER|Judas|SubsPlus|NanDesuKa|FrixySubs)\]/i;
const SKIP_NON_FR_TAG_RE = /\b(SUB[- ]?ITA|SUB[- ]?ESP|CHT|CHS|简繁|BIG5|RAW)\b/i;
const CANDIDATE_MULTI_RE = /\b(multi[- ]?sub|multiple\s+subtitle|multi|erai[- ]?raws|toonshub|varyg|dkb|anime\s*time|web[- ]?dl|webrip|bdrip|bluray)\b/i;

function alreadyHasVostfrTag(title) {
    return typeof title === 'string' && VOSTFR_TAG_RE.test(title);
}

function extractSeeders(item) {
    const attrs = item?.['torznab:attr'];
    if (!Array.isArray(attrs)) return null;
    for (const a of attrs) {
        if (a?.$?.name === 'seeders' && a.$.value !== undefined) {
            const n = Number(a.$.value);
            return Number.isFinite(n) ? n : null;
        }
    }
    return null;
}

function shouldCheckTitleForFrench(title) {
    if (typeof title !== 'string' || !title.trim()) return false;
    if (alreadyHasVostfrTag(title)) return false;
    if (SKIP_NON_FR_RE.test(title) || SKIP_NON_FR_TAG_RE.test(title)) return false;
    return CANDIDATE_MULTI_RE.test(title);
}

function unescapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ');
}

function stripTags(html) {
    return unescapeHtml(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '));
}

function extractSourceUrl(item) {
    if (!item || typeof item !== 'object') return null;
    const candidates = [
        item.comments?.[0],
        item.guid?.[0]?._ || item.guid?.[0],
        item.link?.[0],
    ];
    for (const raw of candidates) {
        if (typeof raw !== 'string') continue;
        const mNyaa = raw.match(NYAA_URL_RE);
        if (mNyaa) return mNyaa[0];
        const mAt = raw.match(ANIMETOSHO_URL_RE);
        if (mAt) return mAt[0];
    }
    return null;
}

function detectFrenchInAnimeToshoHtml(html) {
    if (!html || typeof html !== 'string') return { hasFrench: false, evidence: null };

    // 1. Subtitle selector options: e.g. <option value="3">#3: French(fr) [fre, ASS]</option>
    const selectMatch = html.match(/<select[^>]*data-sframe-select[^>]*>([\s\S]*?)<\/select>/i);
    if (selectMatch) {
        const optionRe = /<option[^>]*>([\s\S]*?)<\/option>/gi;
        let m;
        while ((m = optionRe.exec(selectMatch[1])) !== null) {
            const optText = stripTags(m[1]).trim();
            if (!optText || /^no subtitles$/i.test(optText)) continue;
            if (/(?:\[(?:fre|fra)\b|\b(?:french|fran[çc]ais)\b|\(fr(?:-[a-z]{2})?\))/i.test(optText)) {
                return { hasFrench: true, evidence: `AnimeTosho sub option: ${optText}` };
            }
        }
    }

    // 2. Subtitle table row or .ass/.srt attachment links
    const subRowRe = /<th[^>]*>\s*Subtitles?\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/gi;
    let rowMatch;
    while ((rowMatch = subRowRe.exec(html)) !== null) {
        const cellText = stripTags(rowMatch[1]).replace(/\s+/g, ' ').trim();
        if (/(?:\[(?:fre|fra)\b|\b(?:french|fran[çc]ais|vostfr|subfrench)\b|\(fr(?:-[a-z]{2})?\))/i.test(cellText)) {
            return { hasFrench: true, evidence: `AnimeTosho sub cell: ${cellText.slice(0, 120)}` };
        }
    }

    // 3. Subtitle attachment filenames (e.g. .fre.ass, .fr.ass, French.srt)
    const subFileRe = /([^\/"'<>\s]+\.(?:ass|srt|ssa|vtt|sup))/gi;
    let fm;
    while ((fm = subFileRe.exec(html)) !== null) {
        const fname = fm[1];
        if (/(?:^|[._\-\[\(])(fr|fre|fra|french|vostfr|subfrench)(?:[._\-\]\)]|\.(?:ass|srt|ssa|vtt|sup))/i.test(fname)) {
            return { hasFrench: true, evidence: `AnimeTosho sub file: ${fname}` };
        }
    }

    return { hasFrench: false, evidence: null };
}

function detectFrenchInNyaaHtml(html) {
    if (!html || typeof html !== 'string') return { hasFrench: false, evidence: null };

    const descMatch = html.match(/<div[^>]*id="torrent-description"[^>]*>([\s\S]*?)<\/div>/i);
    const descText = descMatch ? unescapeHtml(descMatch[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')) : '';

    if (descText) {
        const lines = descText.split(/\r?\n/);

        // (a) Subtitle section lines
        const subHeaderRe = /^\s*(?:[-*•`#>\s]*)(?:subtitles?(?:\s+info)?|subs?|sous[-\s]?titres?|softsubs?)\s*[:\-]?\s*(.*)$/i;
        const otherHeaderRe = /^\s*(?:[-*•`#>\s]*)(?:video(?:\s+info)?|audio(?:\s+info)?|chapters?(?:\s+info)?|menu|notes?|plot|synopsis|description|summary|screenshots?|general|source|encode|container)\s*[:\-]/i;
        const frenchSubTokenRe = /(?:\b(?:french|fran[çc]ais|fre|fra|vostfr|subfrench|fr[-_]?fr|cr_french)\b|\[fr\]|\(fr\))/i;

        let inSubSection = false;
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) {
                // Blank line only ends a sub-section if we already saw non-empty content or another header follows
                continue;
            }
            const hm = line.match(subHeaderRe);
            if (hm) {
                inSubSection = true;
                if (hm[1] && frenchSubTokenRe.test(hm[1])) {
                    return { hasFrench: true, evidence: `Nyaa subtitle header: ${line.slice(0, 120)}` };
                }
                continue;
            }
            if (otherHeaderRe.test(line)) {
                inSubSection = false;
                continue;
            }
            if (inSubSection && frenchSubTokenRe.test(line)) {
                return { hasFrench: true, evidence: `Nyaa subtitle line: ${line.slice(0, 120)}` };
            }
        }

        // (b) MediaInfo Text #N blocks (ignore Audio/Video blocks!)
        const blocks = descText.split(/\r?\n\s*\r?\n/);
        for (const block of blocks) {
            const firstLine = (block.trim().split(/\r?\n/)[0] || '').trim();
            if (/^Text(?:\s+#\d+)?$/i.test(firstLine)) {
                if (/Language\s*:\s*French\b/i.test(block)) {
                    return { hasFrench: true, evidence: `Nyaa MediaInfo ${firstLine}: Language: French` };
                }
            }
        }

        // (c) Explicit VOSTFR / SUBFRENCH / Sous-titres declaration anywhere in description
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (/\b(?:VOSTFR|SUBFRENCH)\b/i.test(line) && !/\b(?:no|without|sans)\s+(?:vostfr|subfrench)\b/i.test(line)) {
                return { hasFrench: true, evidence: `Nyaa explicit tag: ${line.slice(0, 120)}` };
            }
        }
    }

    // (d) .torrent-file-list explicit subtitle files (.ass/.srt/etc.)
    const fileListMatch = html.match(/<div[^>]*class="[^"]*torrent-file-list[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i);
    if (fileListMatch) {
        const listText = stripTags(fileListMatch[1]);
        const subFileRe = /([^\s\/\\]+\.(?:ass|srt|ssa|vtt|sup))/gi;
        let fm;
        while ((fm = subFileRe.exec(listText)) !== null) {
            const fname = fm[1];
            if (/(?:^|[._\-\[\(])(fr|fre|fra|french|vostfr|subfrench)(?:[._\-\]\)]|\.(?:ass|srt|ssa|vtt|sup))/i.test(fname)) {
                return { hasFrench: true, evidence: `Nyaa file list sub: ${fname}` };
            }
        }
    }

    return { hasFrench: false, evidence: null };
}

function getCachedVostfr(url) {
    try {
        const row = db.prepare(
            "SELECT value FROM PersistentCache WHERE key = ? AND expires_at > datetime('now')"
        ).get(`vostfr_${url}`);
        if (row) return JSON.parse(row.value);
    } catch (e) {}
    return null;
}

function setCachedVostfr(url, result) {
    try {
        const expires = new Date(Date.now() + CACHE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
        db.prepare(
            'INSERT OR REPLACE INTO PersistentCache (key, value, expires_at) VALUES (?, ?, ?)'
        ).run(`vostfr_${url}`, JSON.stringify(result), expires);
    } catch (e) {}
}

async function checkUrlForFrenchSubs(url, { useCache = true } = {}) {
    if (!url) return { hasFrench: false, evidence: null, cached: false };

    if (useCache) {
        const cached = getCachedVostfr(url);
        if (cached !== null) {
            return { ...cached, cached: true };
        }
    }

    try {
        const resp = await axios.get(url, {
            timeout: FETCH_TIMEOUT_MS,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; Animarr/1.3; +https://lanolicloud.fr)',
                'Accept': 'text/html,application/xhtml+xml',
            },
            responseType: 'text',
        });
        const html = typeof resp.data === 'string' ? resp.data : '';
        let result;
        if (NYAA_URL_RE.test(url)) {
            result = detectFrenchInNyaaHtml(html);
        } else if (ANIMETOSHO_URL_RE.test(url)) {
            result = detectFrenchInAnimeToshoHtml(html);
        } else {
            result = { hasFrench: false, evidence: null };
        }

        if (useCache) {
            setCachedVostfr(url, result);
        }
        return { ...result, cached: false };
    } catch (err) {
        return { hasFrench: false, evidence: null, error: err.message, cached: false };
    }
}

async function enrichItemsWithVostfr(items, { maxChecks = 3, concurrency = 3, budgetMs = 2000 } = {}) {
    if (!Array.isArray(items) || items.length === 0) return 0;

    const uncachedTasks = [];
    let taggedCount = 0;

    for (const item of items) {
        const title = item?.title?.[0];
        if (!shouldCheckTitleForFrench(title)) continue;

        const url = extractSourceUrl(item);
        if (!url) continue;

        // Check SQLite cache first for all matching items (0ms, no network)
        const cached = getCachedVostfr(url);
        if (cached !== null) {
            if (cached.hasFrench) {
                item.title[0] = `${title} [VOSTFR]`;
                taggedCount++;
            }
            continue;
        }

        const seeders = extractSeeders(item);
        if (seeders !== null && seeders <= 0) continue;

        if (uncachedTasks.length < maxChecks) {
            uncachedTasks.push({ item, title, url });
        }
    }

    if (uncachedTasks.length === 0) return taggedCount;

    const start = Date.now();
    let idx = 0;

    async function worker() {
        while (idx < uncachedTasks.length) {
            if (Date.now() - start >= budgetMs) break;
            const current = uncachedTasks[idx++];
            const res = await checkUrlForFrenchSubs(current.url, { useCache: true });
            if (res.hasFrench) {
                current.item.title[0] = `${current.title} [VOSTFR]`;
                taggedCount++;
            }
        }
    }

    const workers = Array.from({ length: Math.min(concurrency, uncachedTasks.length) }, () => worker());
    await Promise.all(workers);

    return taggedCount;
}

module.exports = {
    alreadyHasVostfrTag,
    extractSeeders,
    extractSourceUrl,
    detectFrenchInNyaaHtml,
    detectFrenchInAnimeToshoHtml,
    checkUrlForFrenchSubs,
    enrichItemsWithVostfr,
};
