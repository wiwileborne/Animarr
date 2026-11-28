/**
 * Pure-JS Anime Release Title Parser.
 * Extracts the clean anime title for local lookup WITHOUT altering the original release string.
 */

const BOUNDARY_PATTERNS = [
    // Season / Episode markers
    /\bS\d{1,2}(?:E\d{1,4})?\b/i,
    /\bSeason\s*\d+\b/i,
    /\bEp(?:isode)?\.?\s*\d+\b/i,
    /\s+-\s+\d{1,4}(?:v\d+)?(?:\s|\[|\(|$)/i,
    // Year in brackets or standalone scene year (e.g. .2016. or (2016) or [2016])
    /(?:^|\s|\.)(?:\(|\[)?(?:19\d{2}|20\d{2})(?:\)|\])?(?=\s|\.|\[|\(|$)/,
    // Technical / Release / Language boundary tokens
    /\b(?:2160p|1080p|720p|480p|4K|UHD|WEB[-.\s]?DL|WEBRip|BDRip|BluRay|Blu-Ray|DVDRip|HDTV|HEVC|x264|x265|H\.?264|H\.?265|10bit|VOSTFR|SUBFRENCH|FRENCH|TRUEFRENCH|MULTI|VFF|VFQ|VF|DUAL[-.\s]?AUDIO|RAW|BATCH|COMPLETE|INTEGRALE|INTÉGRALE|UNCENSORED|REPACK|PROPER)\b/i,
    // Any remaining bracketed metadata block after the title
    /\s*[\[【(]/
];

function parseReleaseTitle(rawTitle) {
    if (!rawTitle || typeof rawTitle !== 'string') {
        return { rawTitle: rawTitle || '', cleanTitle: '' };
    }

    let working = rawTitle.trim();

    // 1. Strip leading fansub / release group brackets (e.g. [SubsPlease], (Team), 【Group】)
    while (/^(?:\[[^\]]*\]|\([^)]*\)|【[^】]*】)\s*/.test(working)) {
        working = working.replace(/^(?:\[[^\]]*\]|\([^)]*\)|【[^】]*】)\s*/, '');
    }

    // 2. Strip file extension
    working = working.replace(/\.(mkv|mp4|avi|ts)$/i, '').trim();

    // 3. Replace dots/underscores with spaces if it looks like a scene release (no spaces, or dots between words)
    if (!working.includes(' ') || (working.includes('.') && working.split('.').length >= 3)) {
        working = working.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (working.includes('_')) {
        working = working.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
    }

    // 4. Find earliest cut boundary
    let cutIndex = working.length;
    for (const regex of BOUNDARY_PATTERNS) {
        const match = working.match(regex);
        if (match && typeof match.index === 'number' && match.index > 0 && match.index < cutIndex) {
            cutIndex = match.index;
        }
    }

    let cleanTitle = working.slice(0, cutIndex);

    // 5. Trim trailing dashes, colons, dots, spaces
    cleanTitle = cleanTitle.replace(/[\s\-:–—.]+$/g, '').trim();

    return {
        rawTitle,
        cleanTitle
    };
}

module.exports = {
    parseReleaseTitle
};
