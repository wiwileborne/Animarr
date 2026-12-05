document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const loginScreen = document.getElementById('login-screen');
    const dashboardScreen = document.getElementById('dashboard-screen');
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');
    const logoutBtn = document.getElementById('logout-btn');

    // Modal elements
    const confirmModal = document.getElementById('confirm-modal');
    const confirmTitle = document.getElementById('confirm-title');
    const confirmMsg = document.getElementById('confirm-msg');
    const confirmYes = document.getElementById('confirm-yes');
    const confirmNo = document.getElementById('confirm-no');

    // Tabs
    const navLinks = document.querySelectorAll('.nav-links li');
    const tabContents = document.querySelectorAll('.tab-content');

    // API Base (Relative detection for YunoHost/Subpaths)
    const API_BASE = window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/')) + '/dashboard-api';

    // State
    let authRequired = false;
    let logsPage = 1;
    let dictPage = 1;
    let dictSearch = '';
    let logsTotalPages = 1;
    let dictTotalPages = 1;
    let editingDictId = null;
    let editingRegexId = null;
    let editingOutputRegexId = null;
    let searchTimeout;

    // ---------------- i18n Logic ----------------
    const translations = {
        en: {
            app_name: "Animarr",
            app_subtitle: "Torznab Proxy",
            login_subtitle: "Enter admin password to continue",
            username: "Username",
            password: "Password",
            login_btn: "Login",
            nav_overview: "Overview",
            nav_logs: "Logs",
            nav_dictionary: "Dictionary",
            nav_regex: "Cleaner Rules",
            nav_outputregex: "Prowlarr Rules",
            nav_metadata: "API Search",
            nav_settings: "Settings",
            nav_guide: "Setup Guide",
            logout_btn: "Logout",
            overview_title: "System Overview",
            stat_total: "Total Requests",
            stat_success: "Success Rate",
            stat_cache: "Cached Items",
            stat_24h: "Last 24h",
            stat_offline_db: "Offline Anime DB",
            offline_rss_title: "Offline Database & RSS Sync",
            lbl_enable_offline_db: "Enable Offline Anime DB (Fribb + Manami, no API key needed)",
            lbl_enable_rss_enrichment: "Enable RSS Sync Enrichment (Inject missing TVDB/TMDB/IMDB IDs & Output Rules)",
            btn_sync_offline_db: "Sync Offline DB Now",
            metadata_title: "Metadata API Lookup",
            search_title_label: "Search by Title",
            search_title_desc: "Search AniList, MAL, TMDB & IMDB by text. Cleaner rules are applied before searching.",
            search_title_ph: "Enter anime or movie title...",
            target_both: "Both (Default)",
            target_sonarr: "Sonarr Rules",
            target_radarr: "Radarr Rules",
            btn_search: "Search APIs",
            search_id_label: "Search by ID",
            search_id_desc: "Lookup all alternative titles from TMDB using an external ID.",
            tmdb_id_ph: "TMDB ID (e.g. 378064)",
            imdb_id_ph: "IMDB ID (e.g. tt5323662)",
            tvdb_id_ph: "TVDB ID (e.g. 305074)",
            btn_lookup: "Lookup by ID",
            test_rss_label: "RSS Sync Tester",
            test_rss_desc: "Paste a full torrent release name to see the extracted anime title, injected IDs (TVDB/TMDB/IMDB), and output title.",
            test_rss_ph: "e.g. [SubsPlease] Sousou no Frieren - 01 (1080p) [VOSTFR].mkv",
            btn_test_rss: "Test RSS",
            col_found_title: "Found Title",
            col_sources: "Source(s)",
            col_action: "Action",
            logs_title: "Recent Intercepts",
            btn_refresh: "Refresh",
            col_time: "Time",
            col_orig_query: "Original Query",
            col_clean_query: "Cleaned Query",
            col_resolved: "Resolved Titles",
            col_action_taken: "Action",
            col_code: "Code",
            btn_prev: "Previous",
            btn_next: "Next",
            page_info: "Page {page} of {total}",
            dict_title: "Custom Dictionary",
            btn_export: "Export",
            btn_import: "Import",
            search_dict_ph: "Search title...",
            btn_add_entry: "Add Entry",
            form_dict_title: "Add Dictionary Entry",
            lbl_orig_title: "Original Title (Cleaned)",
            orig_title_ph: "e.g. Shingeki no Kyojin",
            lbl_alt_titles: "Alternate Titles (JSON Array)",
            alt_titles_ph: 'e.g. ["Attack on Titan", "AOT"]',
            lbl_tmdb_id: "TMDB ID",
            lbl_mal_id: "MAL ID",
            lbl_anilist_id: "AniList ID",
            lbl_imdb_id: "IMDB ID",
            lbl_tvdb_id: "TVDB ID",
            lbl_is_anime: "Anime?",
            btn_save: "Save",
            btn_cancel: "Cancel",
            col_orig_title: "Original Title",
            col_alternates: "Alternates",
            col_source: "Source",
            col_actions: "Actions",
            btn_edit: "Edit",
            btn_delete: "Delete",
            btn_add_to_dict: "Add to Dict",
            regex_title: "Regex Cleaner Rules",
            btn_add_rule: "Add Rule",
            tester_title: "Regex Tester",
            tester_ph: "Enter a title to test rules...",
            target_both_apps: "Both Apps",
            target_sonarr_only: "Sonarr Only",
            target_radarr_only: "Radarr Only",
            btn_test: "Test Now",
            res_original: "Original:",
            res_cleaned: "Cleaned (Search):",
            res_output: "Output (Transformed):",
            form_regex_title: "Add Regex Rule",
            lbl_pattern: "Pattern (Regex string)",
            pattern_ph: "e.g. (The Movie|Movie)",
            lbl_replacement: "Replacement",
            replacement_ph: "Replacement string (can be empty)",
            lbl_description: "Description (Optional)",
            desc_ph: "What does this do?",
            lbl_target_app: "Target App",
            lbl_active: "Active",
            col_pattern: "Pattern",
            col_replacement: "Replacement",
            col_target: "Target",
            col_description: "Description",
            col_active: "Active",
            outputregex_title: "Regex Output Rules (Prowlarr Results)",
            form_outputregex_title: "Add Output Regex Rule",
            output_pattern_ph: "e.g. FRENCH",
            output_replacement_ph: "e.g. MULTI",
            config_title: "System Configuration",
            prowlarr_settings_title: "Prowlarr Settings",
            lbl_prowlarr_url: "Prowlarr URL",
            lbl_prowlarr_key: "Prowlarr API Key",
            btn_test_conn: "Test Connection",
            api_integrations_title: "API Integrations",
            api_warning: "Warning: TMDB and at least one Anime API are required.",
            lbl_enable_anilist: "Enable AniList (Anime)",
            lbl_enable_mal: "Enable MyAnimeList (Anime)",
            lbl_enable_tmdb: "Enable TMDB (TV Shows/Movies)",
            lbl_tmdb_key: "TMDB API Key",
            lbl_enable_imdb: "Enable IMDB/OMDB",
            lbl_imdb_key: "OMDB API Key",
            btn_save_config: "Save Configuration",
            maintenance_title: "Maintenance",
            maintenance_desc: "Clear search cache or logs.",
            btn_clear_cache: "Clear Search Cache",
            btn_clear_logs: "Clear DB Logs",
            guide_title: "Setup Guide",
            guide_step1_title: "1. Prowlarr Configuration ⚙️",
            guide_step1_desc: "Change Prowlarr sync level to prevent overwriting:",
            guide_step1_item1: "Open Prowlarr",
            guide_step1_item2: "Settings > Applications",
            guide_step1_item3: "Select Radarr/Sonarr",
            guide_step1_item4: "Sync Level: Add and Remove Only",
            guide_step1_item5: "Save.",
            guide_step2_title: "2. Find URLs in Radarr/Sonarr 🔍",
            guide_step2_desc: "Find the indexer ID in your app settings.",
            guide_step2_item1: "Settings > Indexers",
            guide_step2_item2: "Open indexer (Prowlarr)",
            guide_step2_item3: "Check URL (.../prowlarr/1)",
            guide_step2_item4: "Note the ID (e.g. 1)",
            guide_step3_title: "3. Configure Animarr 🚀",
            guide_step3_desc: "Replace Prowlarr URL with Animarr URL:",
            guide_step3_item1: "Animarr URL: http://your-ip:5000",
            guide_step3_item2: "Replace in Radarr/Sonarr",
            guide_step3_item3: "Example: http://ip:5000/1",
            guide_step3_item4: "Keep same API Key",
            guide_step3_item5: "Test Connection",
            guide_step3_item6: "Save.",
            guide_how_title: "💡 How it works?",
            guide_how_desc: "Animarr intercepts searches, cleans titles via APIs, and proxies back to Prowlarr.",
            confirm_title: "Confirm Action",
            confirm_msg: "Are you sure you want to proceed?",
            btn_confirm: "Confirm",
            // Messages
            msg_delete_dict: "Delete this entry?",
            msg_delete_regex: "Delete this rule?",
            msg_clear_cache: "Clear all cached metadata?",
            msg_clear_logs: "Clear all history?",
            msg_save_success: "Configuration saved!",
            msg_cache_cleared: "Cache cleared!",
            msg_logs_cleared: "Logs cleared!",
            lbl_yes: "Yes",
            lbl_no: "No",
            btn_search_apis: "Search APIs",
            btn_lookup_id: "Lookup by ID",
            msg_searching: "Searching...",
            msg_rules_applied: "Rules Applied: {orig} ➔ <b>{clean}</b>",
            msg_delete_failed: "Delete failed",
            msg_error_network: "Network error",
            msg_save_failed: "Save failed"
        },
        fr: {
            app_name: "Animarr",
            app_subtitle: "Proxy Torznab",
            login_subtitle: "Entrez le mot de passe admin pour continuer",
            username: "Utilisateur",
            password: "Mot de passe",
            login_btn: "Connexion",
            nav_overview: "Aperçu",
            nav_logs: "Logs",
            nav_dictionary: "Dictionnaire",
            nav_regex: "Règles Nettoyage",
            nav_outputregex: "Règles Prowlarr",
            nav_metadata: "Recherche API",
            nav_settings: "Paramètres",
            nav_guide: "Guide d'Installation",
            logout_btn: "Déconnexion",
            overview_title: "Aperçu Système",
            stat_total: "Total Requêtes",
            stat_success: "Taux de Succès",
            stat_cache: "Titres en Cache",
            stat_24h: "Dernières 24h",
            stat_offline_db: "Base Anime Offline",
            offline_rss_title: "Base Offline & Synchro RSS",
            lbl_enable_offline_db: "Activer la Base Anime Offline (Fribb + Manami, sans clé API)",
            lbl_enable_rss_enrichment: "Activer l'enrichissement RSS Sync (Injection IDs TVDB/TMDB/IMDB & Règles)",
            btn_sync_offline_db: "Synchroniser la Base Offline",
            metadata_title: "Recherche de Métadonnées",
            search_title_label: "Recherche par Titre",
            search_title_desc: "Recherchez dans AniList, MAL, TMDB & IMDB. Les règles de nettoyage sont appliquées.",
            search_title_ph: "Entrez le titre de l'anime ou du film...",
            target_both: "Les deux (Par défaut)",
            target_sonarr: "Règles Sonarr",
            target_radarr: "Règles Radarr",
            btn_search: "Rechercher",
            search_id_label: "Recherche par ID",
            search_id_desc: "Récupérez tous les titres alternatifs via un ID externe (TMDB, IMDB, TVDB).",
            tmdb_id_ph: "ID TMDB (ex: 378064)",
            imdb_id_ph: "ID IMDB (ex: tt5323662)",
            tvdb_id_ph: "ID TVDB (ex: 305074)",
            btn_lookup: "Chercher par ID",
            test_rss_label: "Testeur RSS Sync",
            test_rss_desc: "Collez un nom de torrent complet pour voir le titre extrait, les IDs injectés (TVDB/TMDB/IMDB) et le titre de sortie.",
            test_rss_ph: "ex: [SubsPlease] Sousou no Frieren - 01 (1080p) [VOSTFR].mkv",
            btn_test_rss: "Tester RSS",
            col_found_title: "Titre Trouvé",
            col_sources: "Source(s)",
            col_action: "Action",
            logs_title: "Dernières Interceptions",
            btn_refresh: "Rafraîchir",
            col_time: "Heure",
            col_orig_query: "Requête Originale",
            col_clean_query: "Requête Nettoyée",
            col_resolved: "Titres Résolus",
            col_action_taken: "Action",
            col_code: "Code",
            btn_prev: "Précédent",
            btn_next: "Suivant",
            page_info: "Page {page} sur {total}",
            dict_title: "Dictionnaire Personnalisé",
            btn_export: "Exporter",
            btn_import: "Importer",
            search_dict_ph: "Rechercher un titre...",
            btn_add_entry: "Nouvelle Entrée",
            form_dict_title: "Ajouter au Dictionnaire",
            lbl_orig_title: "Titre Original (Nettoyé)",
            orig_title_ph: "ex: Shingeki no Kyojin",
            lbl_alt_titles: "Titres Alternatifs (Tableau JSON)",
            alt_titles_ph: 'ex: ["Attack on Titan", "AOT"]',
            lbl_tmdb_id: "ID TMDB",
            lbl_mal_id: "ID MAL",
            lbl_anilist_id: "ID AniList",
            lbl_imdb_id: "ID IMDB",
            lbl_tvdb_id: "ID TVDB",
            lbl_is_anime: "Anime ?",
            btn_save: "Enregistrer",
            btn_cancel: "Annuler",
            col_orig_title: "Titre Original",
            col_alternates: "Alternates",
            col_source: "Source",
            col_actions: "Actions",
            btn_edit: "Modifier",
            btn_delete: "Supprimer",
            btn_add_to_dict: "Ajouter au Dict",
            regex_title: "Règles de Nettoyage (Regex)",
            btn_add_rule: "Ajouter une Règle",
            tester_title: "Testeur de Regex",
            tester_ph: "Entrez un titre pour tester les règles...",
            target_both_apps: "Les deux Apps",
            target_sonarr_only: "Sonarr Uniquement",
            target_radarr_only: "Radarr Uniquement",
            btn_test: "Tester maintenant",
            res_original: "Original :",
            res_cleaned: "Nettoyé (Recherche) :",
            res_output: "Sortie (Transformé) :",
            form_regex_title: "Ajouter une Règle Regex",
            lbl_pattern: "Pattern (Chaîne Regex)",
            pattern_ph: "ex: (The Movie|Movie)",
            lbl_replacement: "Remplacement",
            replacement_ph: "Chaîne de remplacement (peut être vide)",
            lbl_description: "Description (Optionnel)",
            desc_ph: "Que fait cette règle ?",
            lbl_target_app: "Application Cible",
            lbl_active: "Actif",
            col_pattern: "Pattern",
            col_replacement: "Remplacement",
            col_target: "Cible",
            col_description: "Description",
            col_active: "Actif",
            outputregex_title: "Règles de Sortie Prowlarr",
            form_outputregex_title: "Ajouter une Règle de Sortie",
            output_pattern_ph: "ex: FRENCH",
            output_replacement_ph: "ex: MULTI",
            config_title: "Configuration Système",
            prowlarr_settings_title: "Paramètres Prowlarr",
            lbl_prowlarr_url: "URL Prowlarr",
            lbl_prowlarr_key: "Clé API Prowlarr",
            btn_test_conn: "Tester la Connexion",
            api_integrations_title: "Intégrations API",
            api_warning: "Attention : TMDB et au moins une API Anime sont requis.",
            lbl_enable_anilist: "Activer AniList (Anime)",
            lbl_enable_mal: "Activer MyAnimeList (Anime)",
            lbl_enable_tmdb: "Activer TMDB (Séries/Films)",
            lbl_tmdb_key: "Clé API TMDB",
            lbl_enable_imdb: "Activer IMDB/OMDB",
            lbl_imdb_key: "Clé API OMDB",
            btn_save_config: "Enregistrer la Configuration",
            maintenance_title: "Maintenance",
            maintenance_desc: "Vider le cache de recherche ou les logs.",
            btn_clear_cache: "Vider le Cache",
            btn_clear_logs: "Vider les Logs",
            guide_title: "Guide d'Installation",
            guide_step1_title: "1. Configuration Prowlarr ⚙️",
            guide_step1_desc: "Changez le niveau de synchro pour éviter l'écrasement :",
            guide_step1_item1: "Ouvrez Prowlarr",
            guide_step1_item2: "Paramètres > Applications",
            guide_step1_item3: "Sélectionnez Radarr/Sonarr",
            guide_step1_item4: "Sync Level: Add and Remove Only",
            guide_step1_item5: "Sauvegardez.",
            guide_step2_title: "2. Trouver les IDs 🔍",
            guide_step2_desc: "Trouvez l'ID de l'indexeur dans votre application.",
            guide_step2_item1: "Paramètres > Indexeurs",
            guide_step2_item2: "Ouvrez l'indexeur (Prowlarr)",
            guide_step2_item3: "Vérifiez l'URL (.../prowlarr/1)",
            guide_step2_item4: "Notez l'ID (ex: 1)",
            guide_step3_title: "3. Configurer Animarr 🚀",
            guide_step3_desc: "Remplacez l'URL Prowlarr par celle d'Animarr :",
            guide_step3_item1: "URL Animarr : http://votre-ip:5000",
            guide_step3_item2: "Remplacez dans Radarr/Sonarr",
            guide_step3_item3: "Exemple : http://ip:5000/1",
            guide_step3_item4: "Gardez la même clé API",
            guide_step3_item5: "Testez la connexion",
            guide_step3_item6: "Sauvegardez.",
            guide_how_title: "💡 Comment ça marche ?",
            guide_how_desc: "Animarr intercepte les recherches, nettoie les titres via les APIs, et fait le lien avec Prowlarr.",
            confirm_title: "Confirmer l'action",
            confirm_msg: "Êtes-vous sûr de vouloir continuer ?",
            btn_confirm: "Confirmer",
            // Messages
            msg_delete_dict: "Supprimer cette entrée ?",
            msg_delete_regex: "Supprimer cette règle ?",
            msg_clear_cache: "Vider tout le cache ?",
            msg_clear_logs: "Effacer tout l'historique ?",
            msg_save_success: "Configuration enregistrée !",
            msg_cache_cleared: "Cache vidé avec succès !",
            msg_logs_cleared: "Logs effacés avec succès !",
            lbl_yes: "Oui",
            lbl_no: "Non",
            btn_search_apis: "Rechercher",
            btn_lookup_id: "Chercher par ID",
            msg_searching: "Recherche...",
            msg_rules_applied: "Règles appliquées : {orig} ➔ <b>{clean}</b>",
            msg_delete_failed: "Échec de la suppression",
            msg_error_network: "Erreur réseau",
            msg_save_failed: "Échec de l'enregistrement"
        }
    };

    let currentLang = localStorage.getItem('animarr_lang') || 'en';

    function setLanguage(lang) {
        currentLang = lang;
        localStorage.setItem('animarr_lang', lang);
        
        // Update all elements with data-i18n
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (translations[lang][key]) {
                el.textContent = translations[lang][key];
            }
        });

        // Update placeholders
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (translations[lang][key]) {
                el.placeholder = translations[lang][key];
            }
        });

        // Update active state on language buttons
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
        });

        // Refresh dynamic parts
        loadLogs();
        loadDictionary();
    }

    // ---------------- Actions ----------------

    function showConfirm(titleKey, msgKey, onConfirm) {
        confirmTitle.textContent = translations[currentLang][titleKey] || titleKey;
        confirmMsg.textContent = translations[currentLang][msgKey] || msgKey;
        confirmModal.classList.remove('hidden');

        const handleYes = () => {
            confirmModal.classList.add('hidden');
            confirmYes.removeEventListener('click', handleYes);
            confirmNo.removeEventListener('click', handleNo);
            onConfirm();
        };

        const handleNo = () => {
            confirmModal.classList.add('hidden');
            confirmYes.removeEventListener('click', handleYes);
            confirmNo.removeEventListener('click', handleNo);
        };

        confirmYes.addEventListener('click', handleYes);
        confirmNo.addEventListener('click', handleNo);
    }

    const deleteDict = (id) => {
    showConfirm('modal_confirm', 'msg_delete_dict', async () => {
        try {
            const res = await fetch(`${API_BASE}/dictionary/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) loadDictionary();
            else alert(translations[currentLang]['msg_delete_failed'] || 'Delete failed');
        } catch (e) { alert(translations[currentLang]['msg_error_network'] || 'Network error'); }
    });
};

const editDict = (id, original, alternates, tmdb, mal, anilist, imdb, tvdb, isAnime) => {
    editingDictId = id;
    document.getElementById('dict-original').value = original;
    document.getElementById('dict-alternates').value = alternates;
    document.getElementById('dict-tmdb-id').value = tmdb || '';
    document.getElementById('dict-mal-id').value = mal || '';
    document.getElementById('dict-anilist-id').value = anilist || '';
    document.getElementById('dict-imdb-id').value = imdb || '';
    document.getElementById('dict-tvdb-id').value = tvdb || '';
    document.getElementById('dict-is-anime').checked = !!isAnime;
    const formTitle = document.querySelector('#add-dict-form h3');
    if (formTitle) formTitle.textContent = translations[currentLang]['form_edit_dict'];
    document.getElementById('add-dict-form').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

const deleteRegex = (id) => {
    showConfirm('modal_confirm', 'msg_delete_regex', async () => {
        try {
            const res = await fetch(`${API_BASE}/regex/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) loadRegex();
            else alert('Failed to delete regex');
        } catch (e) { console.error('Delete Regex error', e); }
    });
};

const editRegex = (id, pattern, replacement, description, is_active, applies_to) => {
    editingRegexId = id;
    document.getElementById('regex-pattern').value = pattern;
    document.getElementById('regex-replacement').value = replacement;
    document.getElementById('regex-desc').value = description;
    document.getElementById('regex-active').checked = !!is_active;
    document.getElementById('regex-target').value = applies_to || 'both';
    const formTitle = document.querySelector('#add-regex-form h3');
    if (formTitle) formTitle.textContent = translations[currentLang]['form_edit_regex'];
    document.getElementById('add-regex-form').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

const deleteOutputRegex = (id) => {
    showConfirm('modal_confirm', 'msg_delete_regex', async () => {
        try {
            const res = await fetch(`${API_BASE}/outputregex/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) loadOutputRegex();
            else alert('Failed to delete output regex');
        } catch (e) { console.error('Delete OutputRegex error', e); }
    });
};

const editOutputRegex = (id, pattern, replacement, description, is_active, applies_to) => {
    editingOutputRegexId = id;
    document.getElementById('outputregex-pattern').value = pattern;
    document.getElementById('outputregex-replacement').value = replacement;
    document.getElementById('outputregex-desc').value = description;
    document.getElementById('outputregex-active').checked = !!is_active;
    document.getElementById('outputregex-target').value = applies_to || 'both';
    const formTitle = document.querySelector('#add-outputregex-form h3');
    if (formTitle) formTitle.textContent = translations[currentLang]['form_edit_regex'];
    document.getElementById('add-outputregex-form').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

// Global Exposure
window.deleteDict = deleteDict;
window.editDict = editDict;
window.deleteRegex = deleteRegex;
window.editRegex = editRegex;
window.deleteOutputRegex = deleteOutputRegex;
window.editOutputRegex = editOutputRegex;

// ---------------- Loaders ----------------

async function loadStats() {
    try {
        const res = await fetch(`${API_BASE}/stats`);
        const stats = await res.json();
        document.getElementById('stat-total-req').textContent = stats.logsTotal;
        document.getElementById('stat-success-rate').textContent = `${stats.successRate}%`;
        document.getElementById('stat-cache-total').textContent = stats.cacheTotal;
        document.getElementById('stat-logs-24h').textContent = stats.logs24h;
        const offlineEl = document.getElementById('stat-offline-count');
        if (offlineEl && stats.offlineDb) {
            offlineEl.textContent = Number(stats.offlineDb.animeCount || 0).toLocaleString();
        }
    } catch (e) { }
}

function formatUtcTimestamp(ts) {
    if (!ts) return '-';
    const s = String(ts).trim();
    const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)
        ? s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z')
        : s;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? s : d.toLocaleString();
}

async function loadLogs() {
    try {
        const res = await fetch(`${API_BASE}/logs?page=${logsPage}`);
        if (res.status === 401) return showLogin();
        const result = await res.json();
        logsTotalPages = result.pagination.pages;

        const pageText = (translations[currentLang]['page_info'] || "Page {page} of {total}")
            .replace('{page}', logsPage)
            .replace('{total}', logsTotalPages || 1);
        document.getElementById('page-info-logs').textContent = pageText;
        
        document.getElementById('prev-logs').disabled = logsPage <= 1;
        document.getElementById('next-logs').disabled = logsPage >= logsTotalPages;

        const tbody = document.querySelector('#logs-table tbody');
        tbody.innerHTML = '';
        result.data.forEach(log => {
            let resolvedStr = '-';
            try {
                const arr = JSON.parse(log.resolved_titles);
                resolvedStr = arr.map(a => {
                    const title = typeof a.title === 'string' && a.title.trim() !== '' ? a.title : '[Empty]';
                    const source = a.source || 'unknown';
                    return `<span class="badge" title="${source}">${title} <i>(${source})</i></span>`;
                }).join(' ');
            } catch (e) { }
            const tr = document.createElement('tr');
            tr.innerHTML = `
                    <td>${formatUtcTimestamp(log.timestamp)}</td>
                    <td>${log.original_query || '-'}</td>
                    <td>${log.cleaned_query || '-'}</td>
                    <td>${resolvedStr}</td>
                    <td>${log.action_taken || '-'}</td>
                    <td>${log.prowlarr_response_code || '-'}</td>
                `;
            tbody.appendChild(tr);
        });
    } catch (e) { }
}

async function loadDictionary() {
    try {
        const res = await fetch(`${API_BASE}/dictionary?page=${dictPage}&search=${encodeURIComponent(dictSearch)}`);
        const data = await res.json();
        const tbody = document.querySelector('#dict-table tbody');
        tbody.innerHTML = '';

        data.results.forEach(row => {
            const tr = document.createElement('tr');
            const alternates = JSON.parse(row.alternate_titles || '[]');
            tr.innerHTML = `
                    <td>${row.original_title}</td>
                    <td>${alternates.join(', ')}</td>
                    <td>${row.source} ${row.is_anime ? '<span class="badge">Anime</span>' : ''}</td>
                    <td>
                        <button class="action-btn edit-btn">${translations[currentLang]['btn_edit']}</button>
                        <button class="action-btn delete-btn">${translations[currentLang]['btn_delete']}</button>
                    </td>
                `;

            tr.querySelector('.edit-btn').addEventListener('click', () => editDict(
                row.id, row.original_title, row.alternate_titles,
                row.tmdb_id, row.mal_id, row.anilist_id, row.imdb_id, row.tvdb_id, row.is_anime
            ));
            tr.querySelector('.delete-btn').addEventListener('click', () => deleteDict(row.id));
            tbody.appendChild(tr);
        });

        const pageText = (translations[currentLang]['page_info'] || "Page {page} of {total}")
            .replace('{page}', data.page)
            .replace('{total}', data.totalPages || 1);
        document.getElementById('page-info-dict').textContent = pageText;
        
        dictTotalPages = data.totalPages || 1;
        document.getElementById('prev-dict').disabled = dictPage <= 1;
        document.getElementById('next-dict').disabled = dictPage >= dictTotalPages;
    } catch (e) { console.error('Load Dict error', e); }
}

async function loadRegex() {
    try {
        const res = await fetch(`${API_BASE}/regex`);
        const rules = await res.json();
        const tbody = document.querySelector('#regex-table tbody');
        tbody.innerHTML = '';
        rules.forEach(rule => {
            const tr = document.createElement('tr');
            const targetLabel = rule.applies_to === 'both' ? 'Both' : (rule.applies_to === 'sonarr' ? 'Sonarr' : 'Radarr');
            tr.innerHTML = `
                    <td><code>${rule.pattern}</code></td>
                    <td><code>${rule.replacement}</code></td>
                    <td><span class="badge ${rule.applies_to}">${targetLabel}</span></td>
                    <td>${rule.description || '-'}</td>
                    <td>${rule.is_active ? 'Yes' : 'No'}</td>
                    <td>
                        <button class="action-btn edit-btn">${translations[currentLang]['btn_edit']}</button>
                        <button class="action-btn delete-btn">${translations[currentLang]['btn_delete']}</button>
                    </td>
                `;
            tr.querySelector('.edit-btn').addEventListener('click', (e) => {
                e.preventDefault();
                editRegex(rule.id, rule.pattern, rule.replacement, rule.description, rule.is_active, rule.applies_to);
            });
            tr.querySelector('.delete-btn').addEventListener('click', (e) => {
                e.preventDefault();
                deleteRegex(rule.id);
            });
            tbody.appendChild(tr);
        });
    } catch (e) { }
}

async function loadOutputRegex() {
    try {
        const res = await fetch(`${API_BASE}/outputregex`);
        const rules = await res.json();
        const tbody = document.querySelector('#outputregex-table tbody');
        tbody.innerHTML = '';
        rules.forEach(rule => {
            const tr = document.createElement('tr');
            const targetLabel = rule.applies_to === 'both' ? 'Both' : (rule.applies_to === 'sonarr' ? 'Sonarr' : 'Radarr');
            tr.innerHTML = `
                    <td><code>${rule.pattern}</code></td>
                    <td><code>${rule.replacement}</code></td>
                    <td><span class="badge ${rule.applies_to}">${targetLabel}</span></td>
                    <td>${rule.description || '-'}</td>
                    <td>${rule.is_active ? 'Yes' : 'No'}</td>
                    <td>
                        <button class="action-btn edit-btn">${translations[currentLang]['btn_edit']}</button>
                        <button class="action-btn delete-btn">${translations[currentLang]['btn_delete']}</button>
                    </td>
                `;
            tr.querySelector('.edit-btn').addEventListener('click', (e) => {
                e.preventDefault();
                editOutputRegex(rule.id, rule.pattern, rule.replacement, rule.description, rule.is_active, rule.applies_to);
            });
            tr.querySelector('.delete-btn').addEventListener('click', (e) => {
                e.preventDefault();
                deleteOutputRegex(rule.id);
            });
            tbody.appendChild(tr);
        });
    } catch (e) { }
}

function renderOfflineDbStatus(status) {
    const el = document.getElementById('offline-db-status');
    if (!el || !status) return;
    if (status.isSyncing) {
        el.textContent = '⏳ Syncing...';
        el.style.color = '#f59e0b';
    } else if (status.lastError) {
        el.textContent = `❌ Error: ${status.lastError}`;
        el.style.color = '#ef4444';
    } else if (status.animeCount > 0) {
        const syncDate = status.lastSync ? formatUtcTimestamp(status.lastSync) : '-';
        el.textContent = `✅ ${Number(status.animeCount).toLocaleString()} anime (${Number(status.titleCount).toLocaleString()} titles) • Last sync: ${syncDate}`;
        el.style.color = '#4ade80';
    } else {
        el.textContent = '⚠️ Not synced yet';
        el.style.color = '#94a3b8';
    }
}

async function loadOfflineDbStatus() {
    try {
        const res = await fetch(`${API_BASE}/offline-db/status`);
        if (res.ok) renderOfflineDbStatus(await res.json());
    } catch (e) { }
}

async function loadConfig() {
    try {
        const res = await fetch(`${API_BASE}/config`);
        const conf = await res.json();
        document.getElementById('conf-prowlarr-url').value = conf.PROWLARR_URL || '';
        document.getElementById('conf-prowlarr-key').value = conf.PROWLARR_API_KEY || '';
        document.getElementById('conf-enable-offline-db').checked = conf.ENABLE_OFFLINE_DB !== 'false';
        document.getElementById('conf-enable-rss-enrichment').checked = conf.ENABLE_RSS_ENRICHMENT !== 'false';
        document.getElementById('conf-enable-anilist').checked = conf.ENABLE_ANILIST === 'true';
        document.getElementById('conf-enable-mal').checked = conf.ENABLE_MAL === 'true';
        document.getElementById('conf-enable-tmdb').checked = conf.ENABLE_TMDB === 'true';
        document.getElementById('conf-tmdb-key').value = conf.TMDB_API_KEY || '';
        document.getElementById('conf-enable-imdb').checked = conf.ENABLE_IMDB === 'true';
        document.getElementById('conf-imdb-key').value = conf.IMDB_API_KEY || '';
        loadOfflineDbStatus();
    } catch (e) { }
}

// ---------------- Auth & UI ----------------

function showLogin() {
    loginScreen.classList.remove('hidden');
    dashboardScreen.classList.add('hidden');
}

function showDashboard() {
    loginScreen.classList.add('hidden');
    dashboardScreen.classList.remove('hidden');
    if (authRequired) logoutBtn.classList.remove('hidden');
    loadStats();
    loadLogs();
}

async function init() {
    try {
        const res = await fetch(`${API_BASE}/auth/status`);
        const data = await res.json();
        authRequired = data.authRequired;
        if (authRequired) {
            const testRes = await fetch(`${API_BASE}/logs`);
            if (testRes.status === 401) showLogin();
            else showDashboard();
        } else showDashboard();
    } catch (e) { console.error('Init error', e); }
}

// ---------------- Event Listeners ----------------

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    try {
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (data.success) showDashboard();
        else loginError.textContent = data.error || 'Login failed';
    } catch (e) { loginError.textContent = 'Network error'; }
});

logoutBtn.addEventListener('click', async () => {
    await fetch(`${API_BASE}/auth/logout`, { method: 'POST' });
    showLogin();
});

navLinks.forEach(link => {
    link.addEventListener('click', () => {
        navLinks.forEach(l => l.classList.remove('active'));
        tabContents.forEach(t => t.classList.add('hidden'));
        link.classList.add('active');
        const tabId = link.getAttribute('data-tab');
        const targetContent = document.getElementById(`tab-${tabId}`);
        if (targetContent) targetContent.classList.remove('hidden');

        if (tabId === 'overview') loadStats();
        if (tabId === 'logs') loadLogs();
        if (tabId === 'dictionary') loadDictionary();
        if (tabId === 'regex') loadRegex();
        if (tabId === 'outputregex') loadOutputRegex();
        if (tabId === 'config') loadConfig();
    });
});

// Pagination & Refresh
document.getElementById('refresh-logs').addEventListener('click', () => { logsPage = 1; loadLogs(); });
document.getElementById('prev-logs').addEventListener('click', () => { if (logsPage > 1) { logsPage--; loadLogs(); } });
document.getElementById('next-logs').addEventListener('click', () => { if (logsPage < logsTotalPages) { logsPage++; loadLogs(); } });

document.getElementById('prev-dict').addEventListener('click', () => { if (dictPage > 1) { dictPage--; loadDictionary(); } });
document.getElementById('next-dict').addEventListener('click', () => { if (dictPage < dictTotalPages) { dictPage++; loadDictionary(); } });

document.getElementById('search-dict').addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        dictSearch = e.target.value;
        dictPage = 1;
        loadDictionary();
    }, 300);
});

// API Search Logic
document.getElementById('run-api-search').addEventListener('click', async () => {
    const query = document.getElementById('search-api-query').value;
    const target = document.getElementById('search-api-target').value;
    if (!query) return;

    const btn = document.getElementById('run-api-search');
    btn.disabled = true;
    btn.textContent = translations[currentLang]['msg_searching'];

    try {
        const res = await fetch(`${API_BASE}/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, target })
        });
        const data = await res.json();

        const resultsDiv = document.getElementById('api-search-results');
        const tbody = document.querySelector('#api-results-table tbody');
        tbody.innerHTML = '';

        if (data.results && data.results.length > 0) {
            if (data.original !== data.cleaned) {
                const infoRow = document.createElement('tr');
                const ruleMsg = translations[currentLang]['msg_rules_applied']
                    .replace('{orig}', data.original)
                    .replace('{clean}', data.cleaned);
                infoRow.innerHTML = `<td colspan="3" style="color: var(--primary); font-size: 0.8rem; text-align: center; background: rgba(59, 130, 246, 0.05);">
                        ${ruleMsg}
                    </td>`;
                tbody.appendChild(infoRow);
            }
            data.results.forEach(item => {
                const tr = document.createElement('tr');
                const allTitles = [item.title, ...(item.alternate_titles || [])];
                const displayTitle = item.title;

                tr.innerHTML = `
                        <td>${displayTitle}</td>
                        <td>${item.source}</td>
                        <td><button class="action-btn edit-btn">${translations[currentLang]['btn_add_to_dict']}</button></td>
                    `;
                tr.querySelector('button').addEventListener('click', () => {
                    navLinks.forEach(l => {
                        if (l.getAttribute('data-tab') === 'dictionary') l.click();
                    });
                    document.getElementById('add-dict-btn').click();
                    document.getElementById('dict-original').value = query;

                    document.getElementById('dict-alternates').value = JSON.stringify(allTitles);
                    const ids = item.ids || {};
                    document.getElementById('dict-tmdb-id').value = ids.tmdbId || '';
                    document.getElementById('dict-mal-id').value = ids.malId || '';
                    document.getElementById('dict-anilist-id').value = ids.anilistId || '';
                    document.getElementById('dict-imdb-id').value = ids.imdbId || '';
                    document.getElementById('dict-tvdb-id').value = ids.tvdbId || '';
                    document.getElementById('dict-is-anime').checked = !!item.is_anime;
                });
                tbody.appendChild(tr);
            });
            resultsDiv.classList.remove('hidden');
        } else {
            tbody.innerHTML = '<tr><td colspan="3">No results found</td></tr>';
            resultsDiv.classList.remove('hidden');
        }
    } catch (e) {
        alert('Search failed');
    } finally {
        btn.disabled = false;
        btn.textContent = translations[currentLang]['btn_search_apis'];
    }
});

// ID-based Search Logic
document.getElementById('run-id-search').addEventListener('click', async () => {
    const tmdbid = document.getElementById('search-id-tmdb').value.trim();
    const imdbid = document.getElementById('search-id-imdb').value.trim();
    const tvdbid = document.getElementById('search-id-tvdb').value.trim();
    if (!tmdbid && !imdbid && !tvdbid) return alert('Enter at least one ID');

    const btn = document.getElementById('run-id-search');
    btn.disabled = true;
    btn.textContent = currentLang === 'fr' ? 'Recherche...' : 'Looking up...';

    try {
        const res = await fetch(`${API_BASE}/search-by-id`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tmdbid: tmdbid || undefined, imdbid: imdbid || undefined, tvdbid: tvdbid || undefined })
        });
        const data = await res.json();

        const resultsDiv = document.getElementById('api-search-results');
        const tbody = document.querySelector('#api-results-table tbody');
        tbody.innerHTML = '';

        if (data.results && data.results.length > 0) {
            const idInfo = [];
            if (tmdbid) idInfo.push(`TMDB: ${tmdbid}`);
            if (imdbid) idInfo.push(`IMDB: ${imdbid}`);
            if (tvdbid) idInfo.push(`TVDB: ${tvdbid}`);
            const infoRow = document.createElement('tr');
            infoRow.innerHTML = `<td colspan="3" style="color: var(--primary); font-size: 0.8rem; text-align: center; background: rgba(59, 130, 246, 0.05);">
                    ID Lookup: ${idInfo.join(' | ')} — <b>${data.results.length} titles found</b>
                </td>`;
            tbody.appendChild(infoRow);

            data.results.forEach(item => {
                const tr = document.createElement('tr');
                const allTitles = [item.title, ...(item.alternate_titles || [])];
                const displayTitle = item.title;

                tr.innerHTML = `
                        <td>${displayTitle}</td>
                        <td>${item.source}</td>
                        <td><button class="action-btn edit-btn">${translations[currentLang]['btn_add_to_dict']}</button></td>
                    `;
                tr.querySelector('button').addEventListener('click', () => {
                    navLinks.forEach(l => {
                        if (l.getAttribute('data-tab') === 'dictionary') l.click();
                    });
                    document.getElementById('add-dict-btn').click();
                    document.getElementById('dict-original').value = item.title;
                    document.getElementById('dict-alternates').value = JSON.stringify(allTitles);
                    const ids = item.ids || {};
                    document.getElementById('dict-tmdb-id').value = ids.tmdbId || '';
                    document.getElementById('dict-mal-id').value = ids.malId || '';
                    document.getElementById('dict-anilist-id').value = ids.anilistId || '';
                    document.getElementById('dict-imdb-id').value = ids.imdbId || '';
                    document.getElementById('dict-tvdb-id').value = ids.tvdbId || '';
                    document.getElementById('dict-is-anime').checked = !!item.is_anime;
                });
                tbody.appendChild(tr);
            });
            resultsDiv.classList.remove('hidden');
        } else {
            tbody.innerHTML = '<tr><td colspan="3">No titles found for these IDs</td></tr>';
            resultsDiv.classList.remove('hidden');
        }
    } catch (e) {
        alert('ID lookup failed');
    } finally {
        btn.disabled = false;
        btn.textContent = translations[currentLang]['btn_lookup_id'];
    }
});

// RSS Sync Tester Logic
document.getElementById('run-rss-test').addEventListener('click', async () => {
    const title = document.getElementById('rss-test-title').value.trim();
    const target = document.getElementById('rss-test-target').value;
    if (!title) return;

    const btn = document.getElementById('run-rss-test');
    const resultBox = document.getElementById('rss-test-result');
    btn.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/test-rss-parse`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, target })
        });
        const data = await res.json();
        const ids = data.match?.ids || null;
        const idBadges = ids
            ? [
                ids.tvdbId ? `TVDB: ${ids.tvdbId}` : null,
                ids.tmdbId ? `TMDB: ${ids.tmdbId}` : null,
                ids.imdbId ? `IMDB: ${ids.imdbId}` : null
              ].filter(Boolean).join(' | ') || 'No external IDs'
            : (currentLang === 'fr' ? 'Aucune correspondance sans ambiguïté' : 'No unambiguous match');

        resultBox.innerHTML = `
            <div><strong>${currentLang === 'fr' ? 'Titre extrait' : 'Extracted Title'}:</strong> <code>${data.cleanTitle || '-'}</code></div>
            <div><strong>${currentLang === 'fr' ? 'IDs injectés' : 'Injected IDs'}:</strong> <span style="color: ${ids ? '#4ade80' : '#f59e0b'};">${idBadges}</span></div>
            <div><strong>${currentLang === 'fr' ? 'Titre de sortie (Output Rules)' : 'Output Title'}:</strong> <code>${data.output || '-'}</code></div>
        `;
        resultBox.classList.remove('hidden');
    } catch (e) {
        alert('RSS test failed');
    } finally {
        btn.disabled = false;
    }
});

// Forms submission handlers
document.getElementById('form-dict').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
        original_title: document.getElementById('dict-original').value,
        alternate_titles: document.getElementById('dict-alternates').value,
        tmdb_id: document.getElementById('dict-tmdb-id').value,
        mal_id: document.getElementById('dict-mal-id').value,
        anilist_id: document.getElementById('dict-anilist-id').value,
        imdb_id: document.getElementById('dict-imdb-id').value,
        tvdb_id: document.getElementById('dict-tvdb-id').value,
        is_anime: document.getElementById('dict-is-anime').checked
    };
    try {
        const url = editingDictId ? `${API_BASE}/dictionary/${editingDictId}` : `${API_BASE}/dictionary`;
        const method = editingDictId ? 'PUT' : 'POST';
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if ((await res.json()).success) {
            document.getElementById('add-dict-form').classList.add('hidden');
            document.getElementById('form-dict').reset();
            editingDictId = null;
            loadDictionary();
        } else alert('Failed to save');
    } catch (e) { }
});

document.getElementById('form-regex').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pattern = document.getElementById('regex-pattern').value;
    const replacement = document.getElementById('regex-replacement').value;
    const description = document.getElementById('regex-desc').value;
    const is_active = document.getElementById('regex-active').checked;
    const applies_to = document.getElementById('regex-target').value;

    try {
        const url = editingRegexId ? `${API_BASE}/regex/${editingRegexId}` : `${API_BASE}/regex`;
        const method = editingRegexId ? 'PUT' : 'POST';
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pattern, replacement, description, is_active, applies_to })
        });
        if ((await res.json()).success) {
            document.getElementById('add-regex-form').classList.add('hidden');
            document.getElementById('form-regex').reset();
            editingRegexId = null;
            loadRegex();
        }
    } catch (e) { }
});

document.getElementById('form-outputregex').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pattern = document.getElementById('outputregex-pattern').value;
    const replacement = document.getElementById('outputregex-replacement').value;
    const description = document.getElementById('outputregex-desc').value;
    const is_active = document.getElementById('outputregex-active').checked;
    const applies_to = document.getElementById('outputregex-target').value;

    try {
        const url = editingOutputRegexId ? `${API_BASE}/outputregex/${editingOutputRegexId}` : `${API_BASE}/outputregex`;
        const method = editingOutputRegexId ? 'PUT' : 'POST';
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pattern, replacement, description, is_active, applies_to })
        });
        if ((await res.json()).success) {
            document.getElementById('add-outputregex-form').classList.add('hidden');
            document.getElementById('form-outputregex').reset();
            editingOutputRegexId = null;
            loadOutputRegex();
        }
    } catch (e) { }
});

document.getElementById('test-prowlarr-btn').addEventListener('click', async () => {
    const url = document.getElementById('conf-prowlarr-url').value;
    const apiKey = document.getElementById('conf-prowlarr-key').value;
    const statusEl = document.getElementById('test-prowlarr-status');

    if (!url) {
        statusEl.textContent = '❌ Please enter a URL';
        statusEl.style.color = '#ff4d4d';
        return;
    }

    const btn = document.getElementById('test-prowlarr-btn');
    btn.disabled = true;
    statusEl.textContent = '⏳ Testing...';
    statusEl.style.color = '#aaa';

    try {
        const res = await fetch(`${API_BASE}/test-prowlarr`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, apiKey })
        });
        const data = await res.json();
        if (data.success) {
            statusEl.textContent = '✅ ' + data.message;
            statusEl.style.color = '#4ade80';
        } else {
            statusEl.textContent = '❌ ' + (data.error || 'Connection failed');
            statusEl.style.color = '#ff4d4d';
        }
    } catch (e) {
        statusEl.textContent = '❌ Request failed: ' + e.message;
        statusEl.style.color = '#ff4d4d';
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('sync-offline-db-btn').addEventListener('click', async () => {
    const btn = document.getElementById('sync-offline-db-btn');
    const statusEl = document.getElementById('offline-db-status');
    btn.disabled = true;
    if (statusEl) {
        statusEl.textContent = '⏳ Downloading Fribb + Manami datasets...';
        statusEl.style.color = '#f59e0b';
    }
    try {
        const res = await fetch(`${API_BASE}/offline-db/sync`, { method: 'POST' });
        const data = await res.json();
        if (data.status) renderOfflineDbStatus(data.status);
        else if (!data.success && statusEl) {
            statusEl.textContent = '❌ ' + (data.error || 'Sync failed');
            statusEl.style.color = '#ef4444';
        }
        loadStats();
    } catch (e) {
        if (statusEl) {
            statusEl.textContent = '❌ Sync failed: ' + e.message;
            statusEl.style.color = '#ef4444';
        }
    } finally {
        btn.disabled = false;
    }
});

// Config form
document.getElementById('form-config').addEventListener('submit', async (e) => {
    e.preventDefault();
    const configData = {
        PROWLARR_URL: document.getElementById('conf-prowlarr-url').value,
        PROWLARR_API_KEY: document.getElementById('conf-prowlarr-key').value,
        ENABLE_OFFLINE_DB: document.getElementById('conf-enable-offline-db').checked ? 'true' : 'false',
        ENABLE_RSS_ENRICHMENT: document.getElementById('conf-enable-rss-enrichment').checked ? 'true' : 'false',
        ENABLE_ANILIST: document.getElementById('conf-enable-anilist').checked ? 'true' : 'false',
        ENABLE_MAL: document.getElementById('conf-enable-mal').checked ? 'true' : 'false',
        ENABLE_TMDB: document.getElementById('conf-enable-tmdb').checked ? 'true' : 'false',
        TMDB_API_KEY: document.getElementById('conf-tmdb-key').value,
        ENABLE_IMDB: document.getElementById('conf-enable-imdb').checked ? 'true' : 'false',
        IMDB_API_KEY: document.getElementById('conf-imdb-key').value,
    };
    try {
        const res = await fetch(`${API_BASE}/config`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(configData)
        });
        if ((await res.json()).success) alert(translations[currentLang]['msg_save_success']);
        else alert('Failed to save configuration');
    } catch (e) { alert('Network error'); }
});

document.getElementById('clear-cache-btn').addEventListener('click', () => {
    showConfirm(
        'modal_confirm',
        'msg_clear_cache',
        async () => {
            const btn = document.getElementById('clear-cache-btn');
            btn.disabled = true;
            const oldText = btn.textContent;
            btn.textContent = '...';

            try {
                const res = await fetch(`${API_BASE}/cache`, { method: 'DELETE' });
                const data = await res.json();
                if (data.success) {
                    alert(translations[currentLang]['msg_cache_cleared']);
                    loadStats();
                } else {
                    alert('Failed to clear cache: ' + (data.error || 'Unknown error'));
                }
            } catch (e) {
                alert('Error clearing cache');
            } finally {
                btn.disabled = false;
                btn.textContent = oldText;
            }
        }
    );
});

document.getElementById('clear-logs-btn').addEventListener('click', () => {
    showConfirm(
        'modal_confirm',
        'msg_clear_logs',
        async () => {
            const btn = document.getElementById('clear-logs-btn');
            btn.disabled = true;
            const oldText = btn.textContent;
            btn.textContent = '...';

            try {
                const res = await fetch(`${API_BASE}/logs`, { method: 'DELETE' });
                const data = await res.json();
                if (data.success) {
                    alert(translations[currentLang]['msg_logs_cleared']);
                    loadLogs();
                    loadStats();
                } else {
                    alert('Failed to clear logs: ' + (data.error || 'Unknown error'));
                }
            } catch (e) {
                alert('Error clearing logs');
            } finally {
                btn.disabled = false;
                btn.textContent = oldText;
            }
        }
    );
});

// UI Helpers
document.getElementById('add-dict-btn').addEventListener('click', () => {
    editingDictId = null;
    document.getElementById('form-dict').reset();
    document.querySelector('#add-dict-form h3').textContent = translations[currentLang]['form_add_dict'];
    document.getElementById('add-dict-form').classList.toggle('hidden');
});

document.getElementById('add-regex-btn').addEventListener('click', () => {
    editingRegexId = null;
    document.getElementById('form-regex').reset();
    document.querySelector('#add-regex-form h3').textContent = translations[currentLang]['form_add_regex'];
    document.getElementById('add-regex-form').classList.toggle('hidden');
});

document.getElementById('add-outputregex-btn').addEventListener('click', () => {
    editingOutputRegexId = null;
    document.getElementById('form-outputregex').reset();
    document.querySelector('#add-outputregex-form h3').textContent = translations[currentLang]['form_add_regex'];
    document.getElementById('add-outputregex-form').classList.toggle('hidden');
});

document.getElementById('cancel-dict-btn').addEventListener('click', () => {
    document.getElementById('add-dict-form').classList.add('hidden');
});

document.getElementById('cancel-regex-btn').addEventListener('click', () => {
    document.getElementById('add-regex-form').classList.add('hidden');
});

document.getElementById('cancel-outputregex-btn').addEventListener('click', () => {
    document.getElementById('add-outputregex-form').classList.add('hidden');
});

// Tester Logic
document.getElementById('run-test').addEventListener('click', async () => {
    const title = document.getElementById('test-title').value;
    const target = document.getElementById('test-target').value;
    if (!title) return;
    try {
        const res = await fetch(`${API_BASE}/test`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, target })
        });
        const data = await res.json();
        document.getElementById('res-orig').textContent = data.original;
        document.getElementById('res-cleaned').textContent = data.cleaned;
        document.getElementById('res-output').textContent = data.output;
        document.getElementById('test-result').classList.remove('hidden');
    } catch (e) { }
});

// Language Switcher Events
document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        setLanguage(btn.getAttribute('data-lang'));
    });
});

// Initialize
setLanguage(currentLang);
init();
});
