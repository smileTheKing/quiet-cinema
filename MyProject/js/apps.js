(function (global) {
    'use strict';

    var APP_VERSION = '2.0.3';

    var STORAGE_KEY_APPS = 'quiet_cinema_apps_v1';
    var STORAGE_KEY_VERIFIED = 'quiet_cinema_verified_ids_v1';
    var STORAGE_KEY_BLOCKED = 'quiet_cinema_blocked_ids_v1';
    var STORAGE_KEY_AUTORETURN = 'quiet_cinema_autoreturn_v1';
    var STORAGE_KEY_PREFS = 'quiet_cinema_prefs_v2';
    var STORAGE_KEY_WEATHER = 'quiet_cinema_weather_v1';
    var STORAGE_KEY_CHANNEL = 'quiet_cinema_last_channel_v1';

    var SELF_APP_ID = 'qyewUk8LBl.MyProject';
    var SAMSUNG_MENU_ID = 'org.tizen.menu';
    var SAMSUNG_VIEWER_ID = 'org.tizen.tv-viewer';
    var SAMSUNG_HOME_VIEW = 'com.samsung.tv.homeupdateview';

    var ICONS = {
        youtube: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="10" width="40" height="28" rx="8" stroke="currentColor" stroke-width="2.8"/><path d="M20.5 18.2L30.5 24L20.5 29.8V18.2Z" fill="currentColor"/></svg>',
        netflix: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M13 39V9H18.5L29.5 29.8V9H35V39H29.5L18.5 18.2V39H13Z" fill="currentColor"/></svg>',
        prime: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M15 11H25.5C30.8 11 34.5 14.2 34.5 19.2C34.5 24.2 30.8 27.4 25.5 27.4H19.8V35H15V11ZM19.8 23.1H25.1C27.8 23.1 29.6 21.6 29.6 19.2C29.6 16.8 27.8 15.3 25.1 15.3H19.8V23.1Z" fill="currentColor"/><path d="M12 37.5C18.5 41.8 29.5 41.8 36 37.2" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M32.5 35.8L37.2 36.8L35.4 41.2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        appletv: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="6" y="10" width="36" height="24" rx="5" stroke="currentColor" stroke-width="2.6"/><path d="M17 39H31" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M18 18.2H24.6M21.3 18.2V26.2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M26.5 18.2L29.2 26.2L31.9 18.2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        spotify: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="18" stroke="currentColor" stroke-width="2.6"/><path d="M15.2 19.8C20.8 17.8 28.4 18.2 33.4 21.1" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M16.8 25.3C21.4 23.8 27.4 24.2 31.4 26.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M18.6 30.6C22.2 29.5 26.6 29.8 29.6 31.6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
        browser: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="17" stroke="currentColor" stroke-width="2.6"/><ellipse cx="24" cy="24" rx="8.2" ry="17" stroke="currentColor" stroke-width="2.2"/><path d="M8.2 18.5H39.8M8.2 29.5H39.8" stroke="currentColor" stroke-width="2.2"/></svg>',
        disney: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9.5 29.5C11.5 17 23.8 10.5 35.2 16.2C40.6 18.9 41.2 26.2 35.5 31.2C29.4 36.6 16.2 36.2 12.4 31" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M20.5 17.5V35.5M15 26.5H27" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M33.5 19.5V25.5M30.5 22.5H36.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>',
        xbox: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="17.5" stroke="currentColor" stroke-width="2.6"/><path d="M14.5 11.5C18.5 14 21.8 17.8 24 21.5C26.2 17.8 29.5 14 33.5 11.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M12.5 34.5C15.5 29 19.8 24.8 24 21.5C28.2 24.8 32.5 29 35.5 34.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
        max: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="6" y="12" width="36" height="24" rx="7" stroke="currentColor" stroke-width="2.6"/><path d="M13 30V18L18 25L23 18V30" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="31.5" cy="24" r="5.2" stroke="currentColor" stroke-width="2.6"/><circle cx="31.5" cy="24" r="1.6" fill="currentColor"/></svg>',
        plex: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M16 10H24.5L34 24L24.5 38H16L25.5 24L16 10Z" fill="currentColor"/></svg>',
        jellyfin: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M24 8C20 8 9 31.5 11.5 36.5C14 41.5 34 41.5 36.5 36.5C39 31.5 28 8 24 8Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 19C22.4 19 18 28.4 19 30.4C20 32.4 28 32.4 29 30.4C30 28.4 25.6 19 24 19Z" fill="currentColor"/></svg>',
        stremio: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M24 7L41 24L24 41L7 24L24 7Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M21 18.5L30 24L21 29.5V18.5Z" fill="currentColor"/></svg>',
        twitch: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M10 9H39V29L31 37H24L19 42V37H10V9Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M22 17V26M30 17V26" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
        crunchyroll: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M39 25.5C39 33.5 32.5 40 24.5 40C16.5 40 10 33.5 10 25.5C10 17.5 16.5 11 24.5 11C28.2 11 31.6 12.4 34.2 14.7" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><circle cx="27.5" cy="26.5" r="7.5" stroke="currentColor" stroke-width="2.6"/><circle cx="30" cy="24.5" r="2.2" fill="currentColor"/></svg>',
        hdmi: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 16C8 14.3 9.3 13 11 13H37C38.7 13 40 14.3 40 16V25.5L34.5 32H13.5L8 25.5V16Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M15 21H33M18 26H30" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
        gamepad: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 15H34C38.4 15 41.5 18.8 40.8 23.2L39.4 31.8C38.9 35 35.6 36.6 32.8 34.8L28.5 32H19.5L15.2 34.8C12.4 36.6 9.1 35 8.6 31.8L7.2 23.2C6.5 18.8 9.6 15 14 15Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M16 21V27M13 24H19" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="31" cy="22.5" r="1.7" fill="currentColor"/><circle cx="34.5" cy="25.5" r="1.7" fill="currentColor"/></svg>',
        livetv: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="7" y="14" width="34" height="24" rx="5" stroke="currentColor" stroke-width="2.6"/><path d="M17 7L24 14L31 7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 42H31" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>',
        generic: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="8" y="8" width="13" height="13" rx="3.5" stroke="currentColor" stroke-width="2.6"/><rect x="27" y="8" width="13" height="13" rx="3.5" stroke="currentColor" stroke-width="2.6"/><rect x="8" y="27" width="13" height="13" rx="3.5" stroke="currentColor" stroke-width="2.6"/><rect x="27" y="27" width="13" height="13" rx="3.5" stroke-width="2.6"/></svg>'
    };

    /*
     * First-party brand presets so any app added via Scan TV Apps (Disney+, Xbox, Plex, Jellyfin,
     * Max, Stremio, Twitch, Crunchyroll) gets bespoke palette, category, hint, and vector icon.
     */
    var BRAND_PRESETS = [
        { match: /youtube/i, iconKey: 'youtube', category: 'Video', hint: 'Subscriptions, channels & live streams', accent: '#E25555', rgb: '226, 85, 85', hubId: '111299001912' },
        { match: /netflix/i, iconKey: 'netflix', category: 'Cinema', hint: 'Films, series & originals', accent: '#D84343', rgb: '216, 67, 67', hubId: '3201907018807' },
        { match: /prime|amazon/i, iconKey: 'prime', category: 'Streaming', hint: 'Originals, movies & channels', accent: '#56B5E8', rgb: '86, 181, 232', hubId: '3201910019365' },
        { match: /apple\s*tv|aria-video/i, iconKey: 'appletv', category: 'TV & Film', hint: 'Apple TV+ & purchased library', accent: '#D6DCE5', rgb: '206, 214, 226', hubId: '3201807016597' },
        { match: /spotify/i, iconKey: 'spotify', category: 'Audio', hint: 'Music, albums & podcasts', accent: '#4CC77A', rgb: '76, 199, 122', hubId: '3201606009684' },
        { match: /disney/i, iconKey: 'disney', category: 'Cinema', hint: 'Disney, Pixar, Marvel, Star Wars & Nat Geo', accent: '#4E9AF5', rgb: '78, 154, 245', hubId: '3201901017640' },
        { match: /xbox/i, iconKey: 'xbox', category: 'Cloud Gaming', hint: 'Xbox Game Pass cloud gaming', accent: '#58D66D', rgb: '88, 214, 109', hubId: '3202203026799' },
        { match: /\bmax\b|hbo/i, iconKey: 'max', category: 'Cinema', hint: 'HBO originals, films & series', accent: '#8C7AE6', rgb: '140, 122, 230', hubId: '' },
        { match: /plex/i, iconKey: 'plex', category: 'Media Server', hint: 'Personal cinema library & watchlist', accent: '#E5A00D', rgb: '229, 160, 13', hubId: '' },
        { match: /jellyfin/i, iconKey: 'jellyfin', category: 'Media Server', hint: 'Self-hosted cinema & shows', accent: '#A27BF8', rgb: '162, 123, 248', hubId: '' },
        { match: /stremio/i, iconKey: 'stremio', category: 'Streaming', hint: 'Add-ons, library & discovery', accent: '#8A6FE8', rgb: '138, 111, 232', hubId: '3202306031311' },
        { match: /twitch/i, iconKey: 'twitch', category: 'Live', hint: 'Live gaming, music & creators', accent: '#A970FF', rgb: '169, 112, 255', hubId: '' },
        { match: /crunchyroll/i, iconKey: 'crunchyroll', category: 'Anime', hint: 'Simulcasts, anime series & films', accent: '#F47521', rgb: '244, 117, 33', hubId: '3202302030097' },
        { match: /browser|internet/i, iconKey: 'browser', category: 'Web', hint: 'Open the TV web browser', accent: '#7D95F2', rgb: '125, 149, 242', hubId: '3202010022079' }
    ];

    var HUB_IDS = {
        '9Ur5IzDKqV.TizenYouTube': '111299001912',
        '111299001912': '111299001912',
        'org.tizen.netflix-app': '3201907018807',
        '3201907018807': '3201907018807',
        'org.tizen.primevideo': '3201910019365',
        '3201910019365': '3201910019365',
        'com.samsung.tv.aria-video': '3201807016597',
        '3201807016597': '3201807016597',
        'rJeHak5zRg.Spotify': '3201606009684',
        '3201606009684': '3201606009684',
        'org.tizen.browser': '3202010022079',
        '3202010022079': '3202010022079',
        'MCmYXNxgcu.DisneyPlus': '3201901017640',
        '3201901017640': '3201901017640',
        'GHI3a0zMSx.XboxGamePass': '3202203026799',
        '3202203026799': '3202203026799',
        'com.samsung.tv.SmartThingsApp': '3202311033054',
        '3202311033054': '3202311033054',
        'IkWsFHtOY9.Stremio': '3202306031311',
        'OGLLvqej7u.CrunchyrollWebApp': '3202302030097',
        'org.tizen.globoplayapp': '3202007021424'
    };

    var TIZEN_IDS_BY_HUB = {
        '111299001912': '9Ur5IzDKqV.TizenYouTube',
        '3201907018807': 'org.tizen.netflix-app',
        '3201910019365': 'org.tizen.primevideo',
        '3201807016597': 'com.samsung.tv.aria-video',
        '3201606009684': 'rJeHak5zRg.Spotify',
        '3202010022079': 'org.tizen.browser',
        '3201901017640': 'MCmYXNxgcu.DisneyPlus',
        '3202203026799': 'GHI3a0zMSx.XboxGamePass',
        '3202311033054': 'com.samsung.tv.SmartThingsApp'
    };

    var SAMSUNG_SYSTEM_HIDDEN = new RegExp(
        '^(org\\.volt\\.|org\\.tizen\\.(?!browser$|netflix|primevideo$|globoplay)|org\\.tizen\\.netflixlowmem$|ise-|ug-|d75857a5-)' +
        '|[Ss]ervice$|[Dd]aemon|Preview$|syspopup|[Hh]elper$|AdPlayer|AdSuite|[Kk]eyboard|\\.OTApp$' +
        '|^com\\.samsung\\.calendar-account-manager' +
        '|^com\\.samsung\\.tv\\.(?!store$|SmartThingsApp$|aria-video$|knox-browser-win365$|tvplus$|gaminghub$|samsung-health$|bixby-promotion$|SecurityCenter$)' +
        '|^com\\.samsung\\.tizen\\.' +
        '|^com\\.samsung\\.(ep[-.]|rdm[-.]|SelfDiagnosis$|mtm-banner$|hitcomp$|video-test$)' +
        '|^com\\.sausng\\.' +
        '|^adplatform\\.' +
        '|^(unified-drm-|lib-|p2p-asm|mobilebff$|comss$|acm-watcher$|dmr_service_app$|aifw-|csapi-|capi-|ep-|test-|emergency-log-transmitter$|samsung-easy-support$)'
    );

    var DEFAULT_BLOAT_IDS = {
        'com.samsung.tv.samsung-health': true,
        'com.samsung.tv.bixby-promotion': true,
        'com.samsung.tv.SecurityCenter': true,
        'yL49PNFmjW.PromotionApp': true,
        'HupEmjIB4I.Glance': true,
        '9TYrsHWbaB.klyq': true,
        'zigzSWa1hy.InstagramAirwave': true,
        '4VlIBiGWKj.samsungshell': true,
        'jAfAs7yVDX.TheSix': true,
        'CmeyUlnhYY.LunaWebApp': true,
        'KMZlIHL7Pp.Blacknut1wO': true,
        'WSRedi0001.WorkspaceRedi': true,
        '25emanual1.emanual': true,
        'LBUAQX1exg.Hulu': true,
        'gzcc4LRFBF.Peacock': true,
        'ZmmGjO6VKO.slingtv': true,
        'PvWgqxV3Xa.YouTubeTV': true,
        '3KA0pm7a7V.TubiTV': true,
        'Ob3XhAVMu6.amcplus': true,
        'XtU8fQk2gN.ESPN': true
    };

    var FRIENDLY_TITLES = {
        'NvZ26VG9Yw.HBOGOLAG': 'Max',
        'rJeHak5zRg.Spotify': 'Spotify',
        'evKhCgZelL.AmazonIgnitionLauncher2': 'Prime Video',
        'org.tizen.primevideo': 'Prime Video',
        'com.samsung.tv.aria-video': 'Apple TV',
        'org.tizen.browser': 'Samsung Internet'
    };

    var DEFAULT_APPS = [
        {
            key: 'youtube',
            name: 'YouTube',
            category: 'Video',
            hint: 'Subscriptions, channels & live streams',
            accent: '#E25555',
            rgb: '226, 85, 85',
            iconKey: 'youtube',
            hubId: '111299001912',
            candidateIds: ['9Ur5IzDKqV.TizenYouTube', '111299001912'],
            matchNames: ['youtube'],
            lastOpenedAt: 0,
            visible: true
        },
        {
            key: 'netflix',
            name: 'Netflix',
            category: 'Cinema',
            hint: 'Films, series & originals',
            accent: '#D84343',
            rgb: '216, 67, 67',
            iconKey: 'netflix',
            hubId: '3201907018807',
            candidateIds: ['org.tizen.netflix-app', '3201907018807', '11101200001'],
            matchNames: ['netflix'],
            lastOpenedAt: 0,
            visible: true
        },
        {
            key: 'prime',
            name: 'Prime Video',
            category: 'Streaming',
            hint: 'Originals, movies & channels',
            accent: '#56B5E8',
            rgb: '86, 181, 232',
            iconKey: 'prime',
            hubId: '3201910019365',
            candidateIds: ['org.tizen.primevideo', '3201910019365', '3201512006785'],
            matchNames: ['prime video', 'amazon prime', 'amazon video'],
            lastOpenedAt: 0,
            visible: true
        },
        {
            key: 'appletv',
            name: 'Apple TV',
            category: 'TV & Film',
            hint: 'Apple TV+ & purchased library',
            accent: '#D6DCE5',
            rgb: '206, 214, 226',
            iconKey: 'appletv',
            hubId: '3201807016597',
            candidateIds: ['com.samsung.tv.aria-video', '3201807016597', '3201908019041'],
            matchNames: ['apple tv'],
            lastOpenedAt: 0,
            visible: true
        },
        {
            key: 'spotify',
            name: 'Spotify',
            category: 'Audio',
            hint: 'Music, albums & podcasts',
            accent: '#4CC77A',
            rgb: '76, 199, 122',
            iconKey: 'spotify',
            hubId: '3201606009684',
            candidateIds: ['rJeHak5zRg.Spotify', '3201606009684'],
            matchNames: ['spotify'],
            lastOpenedAt: 0,
            visible: true
        },
        {
            key: 'browser',
            name: 'Samsung Internet',
            category: 'Web',
            hint: 'Open the TV web browser',
            accent: '#7D95F2',
            rgb: '125, 149, 242',
            iconKey: 'browser',
            hubId: '3202010022079',
            candidateIds: ['org.tizen.browser', '3202010022079', '3201907018784'],
            matchNames: ['internet', 'browser'],
            launchControlUrl: 'https://www.google.com',
            lastOpenedAt: 0,
            visible: true
        }
    ];

    /*
     * Private, zero-permission timezone -> representative coordinates table for Open-Meteo weather
     * & sunrise/sunset calculation (ported in spirit from free-my-tv/web/zones.js).
     */
    var TIMEZONE_COORDS = {
        'America/Chicago': [41.88, -87.63, true],
        'America/New_York': [40.71, -74.01, true],
        'America/Detroit': [42.33, -83.05, true],
        'America/Indiana/Indianapolis': [39.77, -86.16, true],
        'America/Denver': [39.74, -104.99, true],
        'America/Phoenix': [33.45, -112.07, true],
        'America/Los_Angeles': [34.05, -118.24, true],
        'America/Anchorage': [61.22, -149.90, true],
        'Pacific/Honolulu': [21.31, -157.86, true],
        'America/Toronto': [43.65, -79.38, false],
        'America/Vancouver': [49.28, -123.12, false],
        'America/Winnipeg': [49.90, -97.14, false],
        'America/Edmonton': [53.54, -113.49, false],
        'America/Halifax': [44.65, -63.57, false],
        'America/Mexico_City': [19.43, -99.13, false],
        'America/Sao_Paulo': [-23.55, -46.63, false],
        'America/Buenos_Aires': [-34.60, -58.38, false],
        'America/Argentina/Buenos_Aires': [-34.60, -58.38, false],
        'America/Bogota': [4.71, -74.07, false],
        'America/Lima': [-12.05, -77.04, false],
        'America/Santiago': [-33.45, -70.67, false],
        'Europe/London': [51.51, -0.13, false],
        'Europe/Dublin': [53.35, -6.26, false],
        'Europe/Lisbon': [38.72, -9.14, false],
        'Europe/Madrid': [40.42, -3.70, false],
        'Europe/Paris': [48.86, 2.35, false],
        'Europe/Berlin': [52.52, 13.40, false],
        'Europe/Amsterdam': [52.37, 4.90, false],
        'Europe/Brussels': [50.85, 4.35, false],
        'Europe/Rome': [41.90, 12.50, false],
        'Europe/Zurich': [47.38, 8.54, false],
        'Europe/Vienna': [48.21, 16.37, false],
        'Europe/Stockholm': [59.33, 18.07, false],
        'Europe/Oslo': [59.91, 10.75, false],
        'Europe/Copenhagen': [55.68, 12.57, false],
        'Europe/Warsaw': [52.23, 21.01, false],
        'Europe/Prague': [50.08, 14.44, false],
        'Europe/Athens': [37.98, 23.73, false],
        'Europe/Istanbul': [41.01, 28.98, false],
        'Asia/Dubai': [25.20, 55.27, false],
        'Asia/Kolkata': [28.61, 77.21, false],
        'Asia/Bangkok': [13.76, 100.50, false],
        'Asia/Singapore': [1.35, 103.82, false],
        'Asia/Hong_Kong': [22.32, 114.17, false],
        'Asia/Shanghai': [31.23, 121.47, false],
        'Asia/Taipei': [25.03, 121.57, false],
        'Asia/Seoul': [37.57, 126.98, false],
        'Asia/Tokyo': [35.68, 139.77, false],
        'Australia/Sydney': [-33.87, 151.21, false],
        'Australia/Melbourne': [-37.81, 144.96, false],
        'Pacific/Auckland': [-36.85, 174.76, false]
    };

    var DEFAULT_PREFS = {
        nightDim: 'auto',    // 'auto' | 'dim' | 'midnight' | 'off'
        ambientMinutes: 5,   // 0 (off) | 3 | 5 | 10 | 15 | 30
        screensaver: 'classic', // classic | aurora | fireplace | words | stars | bounce | showing | flip | shuffle
        sortOrder: 'custom', // 'custom' | 'recent'
        tempUnit: 'auto'     // 'auto' | 'F' | 'C' | 'off'
    };

    function cloneDefaults() {
        return JSON.parse(JSON.stringify(DEFAULT_APPS));
    }

    function readJson(key, fallback) {
        try {
            var raw = global.localStorage.getItem(key);
            if (!raw) {
                return fallback;
            }
            return JSON.parse(raw);
        } catch (err) {
            return fallback;
        }
    }

    function writeJson(key, value) {
        try {
            global.localStorage.setItem(key, JSON.stringify(value));
        } catch (err) {
            // Storage may be unavailable in restricted contexts
        }
    }

    function getIconSvg(iconKey) {
        return ICONS[iconKey] || ICONS.generic;
    }

    function getBrandPreset(nameOrId) {
        var hay = String(nameOrId || '');
        for (var i = 0; i < BRAND_PRESETS.length; i += 1) {
            if (BRAND_PRESETS[i].match.test(hay)) {
                return BRAND_PRESETS[i];
            }
        }
        return null;
    }

    function isTizenRuntime() {
        return typeof global.tizen !== 'undefined' && !!global.tizen.application;
    }

    function getSelfAppId() {
        if (isTizenRuntime()) {
            try {
                return global.tizen.application.getCurrentApplication().appInfo.id || SELF_APP_ID;
            } catch (err) {
                return SELF_APP_ID;
            }
        }
        return SELF_APP_ID;
    }

    /* ---------- Preferences ---------- */

    function loadPrefs() {
        var saved = readJson(STORAGE_KEY_PREFS, null);
        var out = {};
        var k;
        for (k in DEFAULT_PREFS) {
            if (Object.prototype.hasOwnProperty.call(DEFAULT_PREFS, k)) {
                out[k] = (saved && saved[k] !== undefined) ? saved[k] : DEFAULT_PREFS[k];
            }
        }
        return out;
    }

    function savePrefs(prefs) {
        writeJson(STORAGE_KEY_PREFS, prefs);
        return prefs;
    }

    /* ---------- Apps Persistence & Brand Enrichment ---------- */

    function upgradeSavedApps(saved) {
        var defaultsByKey = {};
        var i;
        for (i = 0; i < DEFAULT_APPS.length; i += 1) {
            defaultsByKey[DEFAULT_APPS[i].key] = DEFAULT_APPS[i];
        }

        var valid = [];
        for (i = 0; i < saved.length; i += 1) {
            var item = saved[i];
            if (!item || typeof item !== 'object' || !item.name) {
                continue;
            }
            if (typeof item.lastOpenedAt !== 'number') {
                item.lastOpenedAt = 0;
            }
            var def = defaultsByKey[item.key];
            if (def) {
                if (!item.hubId && def.hubId) {
                    item.hubId = def.hubId;
                }
                if (!Array.isArray(item.candidateIds)) {
                    item.candidateIds = def.candidateIds.slice();
                } else {
                    for (var j = def.candidateIds.length - 1; j >= 0; j -= 1) {
                        var cid = def.candidateIds[j];
                        if (item.candidateIds.indexOf(cid) === -1) {
                            item.candidateIds.unshift(cid);
                        }
                    }
                }
            } else if (!item.sourceSpec) {
                // Enrich custom pinned apps (e.g. Disney+, Xbox, Plex) with brand styling if generic
                var preset = getBrandPreset(item.name + ' ' + ((item.candidateIds && item.candidateIds[0]) || ''));
                if (preset) {
                    if (!item.iconKey || item.iconKey === 'generic') { item.iconKey = preset.iconKey; }
                    if (!item.accent || item.accent === '#E8C589') {
                        item.accent = preset.accent;
                        item.rgb = preset.rgb;
                    }
                    if (!item.hubId && preset.hubId) { item.hubId = preset.hubId; }
                    if (!item.category || item.category === 'Pinned' || item.category === 'Custom') {
                        item.category = preset.category;
                        item.hint = preset.hint;
                    }
                }
            }
            valid.push(item);
        }
        return valid.length > 0 ? valid : cloneDefaults();
    }

    function loadApps() {
        var saved = readJson(STORAGE_KEY_APPS, null);
        if (!Array.isArray(saved) || saved.length === 0) {
            return cloneDefaults();
        }
        return upgradeSavedApps(saved);
    }

    function saveApps(apps) {
        writeJson(STORAGE_KEY_APPS, apps);
    }

    function resetApps() {
        var fresh = cloneDefaults();
        saveApps(fresh);
        writeJson(STORAGE_KEY_VERIFIED, {});
        return fresh;
    }

    function getVerifiedMap() {
        var map = readJson(STORAGE_KEY_VERIFIED, {});
        return map && typeof map === 'object' ? map : {};
    }

    function rememberWorkingId(appKey, appId) {
        if (!appKey || !appId) {
            return;
        }
        var map = getVerifiedMap();
        map[appKey] = appId;
        writeJson(STORAGE_KEY_VERIFIED, map);
    }

    function getPrimaryAppId(app) {
        if (!app) {
            return '';
        }
        if (app.sourceSpec) {
            return app.sourceSpec;
        }
        var verified = getVerifiedMap();
        if (verified[app.key]) {
            return verified[app.key];
        }
        if (app.candidateIds && app.candidateIds.length > 0) {
            return app.candidateIds[0];
        }
        return '';
    }

    function resolveMonitorIds(app) {
        var ids = [];
        var seen = {};
        function add(val) {
            if (!val || typeof val !== 'string' || val.indexOf('source:') === 0) {
                return;
            }
            var clean = val.trim();
            if (!clean) {
                return;
            }
            if (HUB_IDS[clean] && !seen[HUB_IDS[clean]]) {
                seen[HUB_IDS[clean]] = true;
                ids.push(HUB_IDS[clean]);
            }
            if (!seen[clean]) {
                seen[clean] = true;
                ids.push(clean);
            }
        }
        if (app) {
            add(app.hubId);
            add(getPrimaryAppId(app));
            if (Array.isArray(app.candidateIds)) {
                for (var i = 0; i < app.candidateIds.length; i += 1) {
                    add(app.candidateIds[i]);
                }
            }
        }
        return ids;
    }

    function buildCandidateList(app) {
        var list = [];
        var seen = {};
        var verified = getVerifiedMap();

        function pushId(id) {
            if (!id || typeof id !== 'string') {
                return;
            }
            var trimmed = id.trim();
            if (!trimmed) {
                return;
            }
            if (TIZEN_IDS_BY_HUB[trimmed] && !seen[TIZEN_IDS_BY_HUB[trimmed]]) {
                seen[TIZEN_IDS_BY_HUB[trimmed]] = true;
                list.push(TIZEN_IDS_BY_HUB[trimmed]);
            }
            if (!seen[trimmed]) {
                seen[trimmed] = true;
                list.push(trimmed);
            }
        }

        if (verified[app.key]) {
            pushId(verified[app.key]);
        }
        if (Array.isArray(app.candidateIds)) {
            for (var i = 0; i < app.candidateIds.length; i += 1) {
                pushId(app.candidateIds[i]);
            }
        }
        return list;
    }

    /* ---------- Bloatware Blocklist ---------- */

    function getUserBlockedMap() {
        var map = readJson(STORAGE_KEY_BLOCKED, null);
        if (!map || typeof map !== 'object') {
            return {};
        }
        return map;
    }

    function isBloatOrBlocked(appId) {
        if (!appId) {
            return false;
        }
        var userMap = getUserBlockedMap();
        if (userMap[appId] === false) {
            return false;
        }
        return !!(userMap[appId] === true || DEFAULT_BLOAT_IDS[appId]);
    }

    function setAppBlocked(appId, blocked) {
        if (!appId) {
            return;
        }
        var userMap = getUserBlockedMap();
        userMap[appId] = !!blocked;
        writeJson(STORAGE_KEY_BLOCKED, userMap);
    }

    /* ---------- Weather & Sunset Awareness (Open-Meteo, Zero Key, Cached) ---------- */

    function detectTimezone() {
        if (isTizenRuntime() && global.tizen && global.tizen.time) {
            try {
                var tz = global.tizen.time.getLocalTimezone();
                if (tz) {
                    return tz;
                }
            } catch (err) {
                // Fall through
            }
        }
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch (ex) {
            return '';
        }
    }

    function resolveLocationFromTimezone() {
        var tz = detectTimezone();
        if (tz && TIMEZONE_COORDS[tz]) {
            return {
                lat: TIMEZONE_COORDS[tz][0],
                lon: TIMEZONE_COORDS[tz][1],
                fahrenheit: TIMEZONE_COORDS[tz][2],
                tz: tz
            };
        }
        // Fallback by UTC offset hours so even unlisted US/Americas/EU zones work cleanly
        var offsetHours = -new Date().getTimezoneOffset() / 60;
        var isUsOffset = offsetHours >= -10 && offsetHours <= -4;
        if (offsetHours === -6) {
            return { lat: 41.88, lon: -87.63, fahrenheit: true, tz: tz || 'America/Chicago' };
        }
        if (offsetHours === -5 || offsetHours === -4) {
            return { lat: 40.71, lon: -74.01, fahrenheit: true, tz: tz || 'America/New_York' };
        }
        if (offsetHours === -7) {
            return { lat: 39.74, lon: -104.99, fahrenheit: true, tz: tz || 'America/Denver' };
        }
        if (offsetHours === -8) {
            return { lat: 34.05, lon: -118.24, fahrenheit: true, tz: tz || 'America/Los_Angeles' };
        }
        return { lat: 40.71, lon: -74.01, fahrenheit: isUsOffset, tz: tz || 'UTC' };
    }

    function describeWeatherCode(code) {
        if (code === 0) { return 'Clear'; }
        if (code === 1 || code === 2) { return 'Partly cloudy'; }
        if (code === 3) { return 'Overcast'; }
        if (code === 45 || code === 48) { return 'Fog'; }
        if (code >= 51 && code <= 57) { return 'Drizzle'; }
        if (code >= 61 && code <= 67) { return 'Rain'; }
        if (code >= 71 && code <= 77) { return 'Snow'; }
        if (code >= 80 && code <= 82) { return 'Showers'; }
        if (code >= 85 && code <= 86) { return 'Snow showers'; }
        if (code >= 95) { return 'Storm'; }
        return 'Calm';
    }

    function fetchAmbientWeather(tempUnitPref, callback) {
        if (tempUnitPref === 'off') {
            callback(null);
            return;
        }
        var loc = resolveLocationFromTimezone();
        var useFahrenheit = tempUnitPref === 'F' || (tempUnitPref === 'auto' && loc.fahrenheit);
        var unitParam = useFahrenheit ? 'fahrenheit' : 'celsius';
        var unitSymbol = useFahrenheit ? '°F' : '°C';

        var cached = readJson(STORAGE_KEY_WEATHER, null);
        var now = Date.now();
        if (cached && cached.unit === unitParam && cached.fetchedAt && (now - cached.fetchedAt < 20 * 60 * 1000)) {
            callback(cached);
            return;
        }

        // Return stale cache immediately if available while refreshing quietly in background
        if (cached && cached.unit === unitParam) {
            callback(cached);
        }

        var url =
            'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat +
            '&longitude=' + loc.lon +
            '&current=temperature_2m,weather_code,is_day' +
            '&temperature_unit=' + unitParam +
            '&timezone=auto';

        var xhr = new XMLHttpRequest();
        var done = false;
        xhr.open('GET', url, true);
        xhr.timeout = 5000;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4 || done) {
                return;
            }
            done = true;
            if (xhr.status !== 200) {
                return;
            }
            try {
                var data = JSON.parse(xhr.responseText);
                if (!data || !data.current || typeof data.current.temperature_2m !== 'number') {
                    return;
                }
                var payload = {
                    temp: Math.round(data.current.temperature_2m),
                    unit: unitParam,
                    unitSymbol: unitSymbol,
                    condition: describeWeatherCode(data.current.weather_code),
                    isDay: data.current.is_day === 1,
                    fetchedAt: Date.now()
                };
                writeJson(STORAGE_KEY_WEATHER, payload);
                callback(payload);
            } catch (err) {
                // Silent fallback if offline
            }
        };
        xhr.ontimeout = function () { done = true; };
        xhr.onerror = function () { done = true; };
        try {
            xhr.send();
        } catch (ex) {
            // Ignore
        }
    }

    function isNightHours(tempUnitPref) {
        if (tempUnitPref !== 'off') {
            var cached = readJson(STORAGE_KEY_WEATHER, null);
            if (cached && typeof cached.isDay === 'boolean' && (Date.now() - (cached.fetchedAt || 0) < 3 * 3600 * 1000)) {
                return !cached.isDay;
            }
        }
        var hr = new Date().getHours();
        return hr >= 20 || hr < 7;
    }

    /* ---------- About This TV (Model, Tizen Version, Firmware, IP) ---------- */

    function getAboutTvInfo(callback) {
        var info = {
            model: '',
            system: '',
            firmware: '',
            ip: '',
            version: APP_VERSION
        };

        if (!isTizenRuntime() || !global.tizen.systeminfo) {
            callback({
                model: 'Preview Display',
                system: 'Desktop Browser',
                firmware: '',
                ip: 'localhost',
                version: APP_VERSION
            });
            return;
        }

        var sys = global.tizen.systeminfo;
        try {
            info.model = sys.getCapability('http://tizen.org/system/model_name') || '';
        } catch (e1) {}
        try {
            var pv = sys.getCapability('http://tizen.org/feature/platform.version');
            if (pv) { info.system = 'Tizen ' + pv; }
        } catch (e2) {}
        try {
            info.version = global.tizen.application.getCurrentApplication().appInfo.version || APP_VERSION;
        } catch (e3) {}

        var pending = 1;
        var finished = false;
        function doneOne() {
            pending -= 1;
            if (pending <= 0 && !finished) {
                finished = true;
                callback(info);
            }
        }
        setTimeout(function () {
            if (!finished) {
                finished = true;
                callback(info);
            }
        }, 1800);

        function readProp(propName, handler) {
            pending += 1;
            try {
                sys.getPropertyValue(
                    propName,
                    function (val) {
                        if (val) { handler(val); }
                        doneOne();
                    },
                    function () { doneOne(); }
                );
            } catch (ex) {
                doneOne();
            }
        }

        readProp('BUILD', function (v) {
            if (v.model) { info.model = v.model; }
            if (v.buildVersion) { info.firmware = v.buildVersion; }
        });
        readProp('ETHERNET_NETWORK', function (v) {
            if ((v.status === 'CONNECTED' || v.status === 'ON') && v.ipAddress) { info.ip = v.ipAddress; }
        });
        readProp('WIFI_NETWORK', function (v) {
            if (v.status === 'ON' && v.ipAddress && !info.ip) { info.ip = v.ipAddress; }
        });

        doneOne();
    }

    /* ---------- On-TV Auto-Return Guardian ---------- */

    var guardian = {
        enabled: true,
        timer: null,
        paceTimer: null,
        monitorIds: [],
        launchedTizenId: '',
        seenVisible: false,
        seenInContext: false,
        wentAway: false,
        asks: 0,
        waits: 0,
        goneCount: 0,
        asking: false,
        homeWasUp: null,
        homeAsking: false,
        intentionalLeaveUntil: 0
    };

    function loadAutoReturnPref() {
        var saved = readJson(STORAGE_KEY_AUTORETURN, null);
        guardian.enabled = saved === null ? true : !!saved;
        return guardian.enabled;
    }

    function setAutoReturnEnabled(enabled) {
        guardian.enabled = !!enabled;
        writeJson(STORAGE_KEY_AUTORETURN, guardian.enabled);
        if (!guardian.enabled) {
            stopWatch();
        }
        return guardian.enabled;
    }

    function isAutoReturnEnabled() {
        return guardian.enabled;
    }

    function stopWatch() {
        if (guardian.timer) {
            clearInterval(guardian.timer);
            guardian.timer = null;
        }
        if (guardian.paceTimer) {
            clearTimeout(guardian.paceTimer);
            guardian.paceTimer = null;
        }
        guardian.asking = false;
        guardian.homeAsking = false;
    }

    function markIntentionalLeave(durationMs) {
        stopWatch();
        guardian.intentionalLeaveUntil = Date.now() + (durationMs || 8000);
    }

    function comeBackToLauncher() {
        if (!isTizenRuntime()) {
            return;
        }
        var selfId = getSelfAppId();
        function plainLaunch() {
            try {
                global.tizen.application.launch(selfId);
            } catch (err) {
                // Ignore
            }
        }
        try {
            var ctrl = new global.tizen.ApplicationControl(
                'http://tizen.org/appcontrol/operation/default',
                null,
                null,
                null,
                []
            );
            global.tizen.application.launchAppControl(ctrl, selfId, null, plainLaunch);
        } catch (ex) {
            plainLaunch();
        }
    }

    function checkPort8001Visible(ids, done) {
        var idx = 0;
        var sawBooleanFalse = false;
        function next() {
            if (idx >= ids.length) {
                done(sawBooleanFalse ? false : null);
                return;
            }
            var targetId = ids[idx];
            idx += 1;
            var xhr = new XMLHttpRequest();
            var finished = false;
            xhr.open('GET', 'http://127.0.0.1:8001/api/v2/applications/' + encodeURIComponent(targetId), true);
            xhr.timeout = 1400;
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4 || finished) {
                    return;
                }
                finished = true;
                var parsed = null;
                try {
                    parsed = JSON.parse(xhr.responseText);
                } catch (err) {
                    parsed = null;
                }
                if (xhr.status === 200 && parsed && typeof parsed.visible === 'boolean') {
                    if (parsed.visible === true) {
                        // Only pin to targetId once it positively reports visible: true
                        ids.length = 0;
                        ids.push(targetId);
                        done(true);
                    } else {
                        sawBooleanFalse = true;
                        next();
                    }
                } else if (xhr.status === 401 || xhr.status === 403) {
                    guardian.port8001Blocked = true;
                    done(null);
                } else {
                    next();
                }
            };
            xhr.ontimeout = function () {
                if (!finished) {
                    finished = true;
                    done(undefined);
                }
            };
            xhr.onerror = xhr.ontimeout;
            try {
                xhr.send();
            } catch (ex) {
                if (!finished) {
                    finished = true;
                    done(undefined);
                }
            }
        }
        next();
    }

    function checkRunningContexts(targetTizenId, done) {
        if (!isTizenRuntime() || typeof global.tizen.application.getAppsContext !== 'function') {
            done(null);
            return;
        }
        try {
            global.tizen.application.getAppsContext(
                function (contexts) {
                    var homeUp = false;
                    var appRunning = false;
                    for (var i = 0; i < contexts.length; i += 1) {
                        var aid = contexts[i] && contexts[i].appId;
                        if (aid === SAMSUNG_HOME_VIEW) {
                            homeUp = true;
                        }
                        if (targetTizenId && aid === targetTizenId) {
                            appRunning = true;
                        }
                    }
                    done({ homeUp: homeUp, appRunning: appRunning });
                },
                function () {
                    done(null);
                }
            );
        } catch (ex) {
            done(null);
        }
    }

    function armWatchBack(app, usedTizenId) {
        stopWatch();
        if (!isTizenRuntime() || !guardian.enabled || !app || app.sourceSpec) {
            return;
        }
        var monitorIds = resolveMonitorIds(app);
        if (monitorIds.length === 0) {
            return;
        }

        guardian.monitorIds = monitorIds;
        guardian.launchedTizenId = usedTizenId || getPrimaryAppId(app) || '';
        guardian.seenVisible = false;
        guardian.seenInContext = false;
        guardian.wentAway = false;
        guardian.asks = 0;
        guardian.waits = 0;
        guardian.goneCount = 0;
        guardian.asking = false;
        guardian.port8001Blocked = false;
        guardian.homeWasUp = null;
        guardian.homeAsking = false;

        function scheduleNextPace() {
            if (!guardian.timer || guardian.paceTimer) {
                return;
            }
            guardian.paceTimer = setTimeout(function () {
                guardian.paceTimer = null;
                if (guardian.timer && document.hidden) {
                    pollStep();
                }
            }, 220);
        }

        function askVisibility(isImmediateConfirm) {
            if (!guardian.timer || guardian.asking) {
                return;
            }
            if (!guardian.seenVisible && guardian.asks >= 60) {
                if (guardian.homeWasUp === null && !guardian.seenInContext) {
                    stopWatch();
                }
                return;
            }
            guardian.asks += 1;
            guardian.asking = true;

            checkPort8001Visible(guardian.monitorIds, function (isVisible) {
                guardian.asking = false;
                if (!guardian.timer) {
                    return;
                }
                if (isVisible === true) {
                    guardian.seenVisible = true;
                    guardian.goneCount = 0;
                    scheduleNextPace();
                    return;
                }
                if (isVisible === false && guardian.seenVisible && document.hidden) {
                    guardian.goneCount += 1;
                    if (guardian.goneCount >= 2) {
                        stopWatch();
                        comeBackToLauncher();
                        return;
                    }
                    askVisibility(true);
                    return;
                }
                if (!isImmediateConfirm) {
                    scheduleNextPace();
                }
            });
        }

        function pollStep() {
            if (!guardian.timer) {
                return;
            }
            if (!document.hidden) {
                if (guardian.wentAway) {
                    stopWatch();
                    return;
                }
                guardian.waits += 1;
                if (guardian.waits > 70) {
                    stopWatch();
                }
                return;
            }

            guardian.wentAway = true;

            if (!guardian.homeAsking) {
                guardian.homeAsking = true;
                checkRunningContexts(guardian.launchedTizenId, function (ctxState) {
                    guardian.homeAsking = false;
                    if (!guardian.timer || !ctxState) {
                        return;
                    }
                    if (ctxState.homeUp === true && guardian.homeWasUp === false && document.hidden) {
                        stopWatch();
                        comeBackToLauncher();
                        return;
                    }
                    guardian.homeWasUp = ctxState.homeUp;

                    if (ctxState.appRunning) {
                        guardian.seenInContext = true;
                    } else if (guardian.seenInContext && (!guardian.seenVisible || guardian.port8001Blocked) && document.hidden) {
                        stopWatch();
                        comeBackToLauncher();
                    }
                });
            }

            askVisibility(false);
        }

        guardian.timer = setInterval(pollStep, 250);
    }

    function detectExternalAppOpen(apps) {
        if (!isTizenRuntime() || !guardian.enabled || guardian.timer) {
            return;
        }
        if (Date.now() < guardian.intentionalLeaveUntil) {
            return;
        }
        setTimeout(function () {
            if (!document.hidden || guardian.timer || !guardian.enabled) {
                return;
            }
            var list = Array.isArray(apps) ? apps : [];
            var idx = 0;

            function probeNext() {
                if (!document.hidden || guardian.timer || idx >= list.length) {
                    return;
                }
                var candidate = list[idx];
                idx += 1;
                if (!candidate || candidate.sourceSpec) {
                    probeNext();
                    return;
                }
                var ids = resolveMonitorIds(candidate);
                if (ids.length === 0) {
                    probeNext();
                    return;
                }
                checkPort8001Visible(ids, function (vis) {
                    if (vis === true && document.hidden && !guardian.timer) {
                        armWatchBack(candidate);
                    } else {
                        probeNext();
                    }
                });
            }

            probeNext();
        }, 900);
    }

    /* ---------- HDMI Inputs, Live TV & Native TV Settings ---------- */

    function getRawVideoSources(done, includeDisconnected) {
        if (!isTizenRuntime() || !global.tizen.systeminfo) {
            done(null);
            return;
        }
        try {
            global.tizen.systeminfo.getPropertyValue(
                'VIDEOSOURCE',
                function (v) {
                    if (!v || !v.connected) {
                        done(null);
                        return;
                    }
                    var list = includeDisconnected
                        ? v.connected.concat(v.disconnected || [])
                        : v.connected;
                    done(list);
                },
                function () {
                    done(null);
                }
            );
        } catch (ex) {
            done(null);
        }
    }

    function detectInputIcon(label, type) {
        if (type === 'TV') {
            return 'livetv';
        }
        if (label && /playstation|\bps[2-5]\b|xbox|nintendo|switch|console|steam|deck|game/i.test(label)) {
            return 'gamepad';
        }
        return 'hdmi';
    }

    function getTvInputs(callback) {
        var inputs = [
            { sourceSpec: 'source:HDMI:1', portLabel: 'HDMI 1', name: 'HDMI 1', type: 'HDMI', number: 1, connected: false, iconKey: 'hdmi' },
            { sourceSpec: 'source:HDMI:2', portLabel: 'HDMI 2', name: 'HDMI 2', type: 'HDMI', number: 2, connected: false, iconKey: 'hdmi' },
            { sourceSpec: 'source:HDMI:3', portLabel: 'HDMI 3', name: 'HDMI 3', type: 'HDMI', number: 3, connected: false, iconKey: 'hdmi' },
            { sourceSpec: 'source:HDMI:4', portLabel: 'HDMI 4', name: 'HDMI 4', type: 'HDMI', number: 4, connected: false, iconKey: 'hdmi' },
            { sourceSpec: 'source:TV:1', portLabel: 'Tuner', name: 'Live TV', type: 'TV', number: 1, connected: true, iconKey: 'livetv' }
        ];

        if (!isTizenRuntime()) {
            inputs[0].connected = true;
            inputs[0].name = 'HDMI 1 · Apple TV 4K';
            inputs[1].connected = true;
            inputs[1].name = 'PlayStation 5';
            inputs[1].iconKey = 'gamepad';
            callback(inputs);
            return;
        }

        getRawVideoSources(function (connectedList) {
            var i;
            var maxHdmiSeen = 0;

            if (connectedList) {
                for (i = 0; i < connectedList.length; i += 1) {
                    var c = connectedList[i];
                    if (c.type === 'HDMI' && c.number >= 1 && c.number <= 4) {
                        inputs[c.number - 1].connected = true;
                        if (c.number > maxHdmiSeen) {
                            maxHdmiSeen = c.number;
                        }
                    }
                }
            }

            getRawVideoSources(function (allList) {
                if (allList) {
                    for (var k = 0; k < allList.length; k += 1) {
                        var src = allList[k];
                        if (src.type === 'HDMI' && src.number >= 1 && src.number <= 4) {
                            if (src.number > maxHdmiSeen) {
                                maxHdmiSeen = src.number;
                            }
                            var custom = (src.editName || '').trim();
                            if (custom && !/^hdmi\s*\d*$/i.test(custom)) {
                                inputs[src.number - 1].name = custom;
                                inputs[src.number - 1].iconKey = detectInputIcon(custom, 'HDMI');
                            }
                        }
                    }
                }

                var portLimit = maxHdmiSeen >= 3 ? maxHdmiSeen : 3;
                var filtered = [];
                for (var m = 0; m < inputs.length; m += 1) {
                    if (inputs[m].type !== 'HDMI' || inputs[m].number <= portLimit) {
                        filtered.push(inputs[m]);
                    }
                }
                callback(filtered);
            }, true);
        }, false);
    }

    function tuneLastBroadcastChannel(done) {
        if (!isTizenRuntime() || !global.tizen.tvchannel) {
            done();
            return;
        }
        var finished = false;
        function finish() {
            if (!finished) {
                finished = true;
                done();
            }
        }
        setTimeout(finish, 2200);

        function tryList(mode, onEmpty) {
            try {
                global.tizen.tvchannel.getChannelList(
                    function (channels) {
                        if (finished) {
                            return;
                        }
                        if (!channels || !channels.length) {
                            onEmpty();
                            return;
                        }
                        var saved = readJson(STORAGE_KEY_CHANNEL, null);
                        var pick = channels[0];
                        if (saved) {
                            for (var i = 0; i < channels.length; i += 1) {
                                if (channels[i].major === saved.major && channels[i].minor === saved.minor) {
                                    pick = channels[i];
                                    break;
                                }
                            }
                        }
                        var opt = { major: pick.major, minor: pick.minor };
                        if (pick.ptc) { opt.ptc = pick.ptc; }
                        if (pick.sourceID) { opt.sourceID = pick.sourceID; }
                        if (pick.programNumber) { opt.programNumber = pick.programNumber; }
                        try {
                            global.tizen.tvchannel.tune(
                                opt,
                                { onsuccess: finish, onnosignal: finish, onprograminforeceived: function () {} },
                                finish
                            );
                        } catch (err) {
                            finish();
                        }
                    },
                    onEmpty,
                    mode,
                    0,
                    500
                );
            } catch (ex) {
                onEmpty();
            }
        }

        tryList('DIGITAL', function () {
            tryList('ALL', finish);
        });
    }

    function noteCurrentChannel() {
        if (!isTizenRuntime() || !global.tizen.tvchannel) {
            return;
        }
        try {
            var ch = global.tizen.tvchannel.getCurrentChannel();
            if (ch && typeof ch.major === 'number') {
                writeJson(STORAGE_KEY_CHANNEL, { major: ch.major, minor: ch.minor || 0, ptc: ch.ptc || 0 });
            }
        } catch (ex) {
            // Ignore
        }
    }

    function switchToSource(sourceSpec, callbacks) {
        var cb = callbacks || {};
        markIntentionalLeave(15000);

        if (!isTizenRuntime()) {
            if (cb.onPreview) {
                cb.onPreview(sourceSpec);
            }
            return;
        }

        var parts = String(sourceSpec || '').split(':');
        var type = parts[1] || 'HDMI';
        var number = parseInt(parts[2], 10) || 1;
        var isTv = type === 'TV';

        function openViewer() {
            try {
                global.tizen.application.launch(
                    SAMSUNG_VIEWER_ID,
                    function () {
                        if (cb.onSuccess) {
                            cb.onSuccess(sourceSpec);
                        }
                    },
                    function () {
                        hideLauncher();
                        if (cb.onSuccess) {
                            cb.onSuccess(sourceSpec);
                        }
                    }
                );
            } catch (ex) {
                hideLauncher();
                if (cb.onSuccess) {
                    cb.onSuccess(sourceSpec);
                }
            }
        }

        getRawVideoSources(function (sources) {
            var matched = null;
            if (sources) {
                for (var i = 0; i < sources.length; i += 1) {
                    if (sources[i].type === type && sources[i].number === number) {
                        matched = sources[i];
                        break;
                    }
                }
            }

            if (!matched) {
                if (isTv) {
                    tuneLastBroadcastChannel(openViewer);
                } else if (cb.onError) {
                    cb.onError('Port ' + type + ' ' + number + ' was not reported by this TV.');
                }
                return;
            }

            if (!global.tizen.tvwindow || typeof global.tizen.tvwindow.setSource !== 'function') {
                if (cb.onError) {
                    cb.onError('TV window source switching privilege is missing.');
                }
                return;
            }

            try {
                global.tizen.tvwindow.setSource(
                    matched,
                    function () {
                        if (isTv) {
                            tuneLastBroadcastChannel(openViewer);
                        } else {
                            openViewer();
                        }
                    },
                    function (err) {
                        if (isTv) {
                            tuneLastBroadcastChannel(openViewer);
                        } else if (cb.onError) {
                            cb.onError((err && err.message) || 'Could not switch to ' + type + ' ' + number + '.');
                        }
                    }
                );
            } catch (ex) {
                if (cb.onError) {
                    cb.onError(ex.message || 'Could not switch input source.');
                }
            }
        }, true);
    }

    function openTvSettings(onSuccess, onError) {
        markIntentionalLeave(15000);

        if (!isTizenRuntime()) {
            if (onError) {
                onError('Opens Samsung native TV Settings when running on your TV.');
            }
            return;
        }

        function fallbackMenu() {
            try {
                global.tizen.application.launch(
                    SAMSUNG_MENU_ID,
                    function () {
                        if (onSuccess) { onSuccess(); }
                    },
                    function (err) {
                        if (onError) { onError((err && err.message) || 'TV Settings menu unavailable.'); }
                    }
                );
            } catch (ex) {
                if (onError) { onError(ex.message || 'TV Settings menu unavailable.'); }
            }
        }

        try {
            var ctrl = new global.tizen.ApplicationControl(
                'http://tizen.org/appcontrol/operation/setting',
                null,
                null,
                null,
                []
            );
            global.tizen.application.launchAppControl(
                ctrl,
                null,
                function () {
                    if (onSuccess) { onSuccess(); }
                },
                fallbackMenu
            );
        } catch (ex) {
            fallbackMenu();
        }
    }

    function hideLauncher() {
        markIntentionalLeave(10000);
        if (!isTizenRuntime()) {
            return false;
        }
        try {
            var current = global.tizen.application.getCurrentApplication();
            if (typeof current.hide === 'function') {
                current.hide();
                return true;
            }
            current.exit();
            return true;
        } catch (ex) {
            return false;
        }
    }

    /* ---------- App Launching & Filtered App Scanner ---------- */

    function launchTizenApp(app, callbacks) {
        var cb = callbacks || {};

        if (app && app.sourceSpec) {
            switchToSource(app.sourceSpec, cb);
            return;
        }

        var ids = buildCandidateList(app);

        if (!isTizenRuntime()) {
            if (cb.onPreview) {
                cb.onPreview(ids[0] || 'unknown');
            }
            return;
        }

        stopWatch();
        var lastError = '';

        function onAppOpened(usedId) {
            armWatchBack(app, usedId);
            if (cb.onSuccess) {
                cb.onSuccess(usedId);
            }
        }

        function tryAppControlFallback() {
            if (!app.launchControlUrl || typeof global.tizen.ApplicationControl !== 'function') {
                if (cb.onError) {
                    cb.onError(lastError || 'No matching App ID found on this TV.');
                }
                return;
            }
            try {
                var appControl = new global.tizen.ApplicationControl(
                    'http://tizen.org/appcontrol/operation/view',
                    app.launchControlUrl
                );
                global.tizen.application.launchAppControl(
                    appControl,
                    null,
                    function () {
                        onAppOpened('AppControl');
                    },
                    function (err) {
                        if (cb.onError) {
                            cb.onError((err && err.message) || lastError || 'Unable to launch app.');
                        }
                    }
                );
            } catch (ex) {
                if (cb.onError) {
                    cb.onError(ex.message || lastError || 'Unable to launch app.');
                }
            }
        }

        function attempt(index) {
            if (index >= ids.length) {
                tryAppControlFallback();
                return;
            }
            var candidateId = ids[index];
            try {
                global.tizen.application.launch(
                    candidateId,
                    function () {
                        rememberWorkingId(app.key, candidateId);
                        onAppOpened(candidateId);
                    },
                    function (err) {
                        lastError = (err && err.message) ? err.message : String(err || 'Launch failed');
                        attempt(index + 1);
                    }
                );
            } catch (ex) {
                lastError = ex && ex.message ? ex.message : String(ex);
                attempt(index + 1);
            }
        }

        attempt(0);
    }

    function scanInstalledApps(onSuccess, onError, options) {
        var opts = options || {};
        var includeBloat = !!opts.includeBloat;

        if (!isTizenRuntime() || typeof global.tizen.application.getAppsInfo !== 'function') {
            if (onError) {
                onError('TV app scan is only available when running on Samsung Tizen TV.');
            }
            return;
        }

        var selfId = getSelfAppId();

        try {
            global.tizen.application.getAppsInfo(
                function (appsInfo) {
                    var results = [];
                    var hiddenSystemCount = 0;
                    var hiddenBloatCount = 0;
                    var seen = {};

                    for (var i = 0; i < appsInfo.length; i += 1) {
                        var info = appsInfo[i];
                        if (!info || !info.id || info.id === selfId || seen[info.id]) {
                            continue;
                        }
                        if (info.show === false || SAMSUNG_SYSTEM_HIDDEN.test(info.id)) {
                            hiddenSystemCount += 1;
                            continue;
                        }
                        var isBloat = isBloatOrBlocked(info.id);
                        if (isBloat && !includeBloat) {
                            hiddenBloatCount += 1;
                            continue;
                        }
                        seen[info.id] = true;
                        var cleanTitle = FRIENDLY_TITLES[info.id] || info.name || info.id;
                        results.push({
                            id: info.id,
                            hubId: HUB_IDS[info.id] || '',
                            name: cleanTitle,
                            isBloat: isBloat
                        });
                    }

                    results.sort(function (a, b) {
                        return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
                    });

                    if (onSuccess) {
                        onSuccess(results, {
                            systemFiltered: hiddenSystemCount,
                            bloatFiltered: hiddenBloatCount
                        });
                    }
                },
                function (err) {
                    if (onError) {
                        onError((err && err.message) || 'This TV firmware restricts reading the installed app list.');
                    }
                }
            );
        } catch (ex) {
            if (onError) {
                onError((ex && ex.message) || 'Unable to query installed apps.');
            }
        }
    }

    function autoResolveInstalledIds(apps, onResolved) {
        if (!isTizenRuntime()) {
            return;
        }
        scanInstalledApps(
            function (installed) {
                var byId = {};
                var i;
                for (i = 0; i < installed.length; i += 1) {
                    byId[installed[i].id] = installed[i];
                }

                var updated = 0;
                for (i = 0; i < apps.length; i += 1) {
                    var app = apps[i];
                    if (app.sourceSpec) {
                        continue;
                    }
                    var matchedId = null;

                    if (Array.isArray(app.candidateIds)) {
                        for (var j = 0; j < app.candidateIds.length; j += 1) {
                            if (byId[app.candidateIds[j]]) {
                                matchedId = app.candidateIds[j];
                                break;
                            }
                        }
                    }

                    if (!matchedId && Array.isArray(app.matchNames)) {
                        for (var k = 0; k < installed.length; k += 1) {
                            var lowerName = installed[k].name.toLowerCase();
                            for (var m = 0; m < app.matchNames.length; m += 1) {
                                if (lowerName.indexOf(app.matchNames[m]) !== -1) {
                                    matchedId = installed[k].id;
                                    break;
                                }
                            }
                            if (matchedId) {
                                break;
                            }
                        }
                    }

                    if (matchedId) {
                        rememberWorkingId(app.key, matchedId);
                        if (HUB_IDS[matchedId] && !app.hubId) {
                            app.hubId = HUB_IDS[matchedId];
                        }
                        updated += 1;
                    }
                }

                if (onResolved) {
                    onResolved(updated, installed.length);
                }
            },
            function () {
                // Silent fallback: keep curated candidate IDs
            },
            { includeBloat: false }
        );
    }

    loadAutoReturnPref();

    global.QuietCinemaApps = {
        version: APP_VERSION,
        loadApps: loadApps,
        saveApps: saveApps,
        resetApps: resetApps,
        loadPrefs: loadPrefs,
        savePrefs: savePrefs,
        getIconSvg: getIconSvg,
        getBrandPreset: getBrandPreset,
        getPrimaryAppId: getPrimaryAppId,
        rememberWorkingId: rememberWorkingId,
        isTizenRuntime: isTizenRuntime,
        launchTizenApp: launchTizenApp,
        scanInstalledApps: scanInstalledApps,
        autoResolveInstalledIds: autoResolveInstalledIds,
        isBloatOrBlocked: isBloatOrBlocked,
        setAppBlocked: setAppBlocked,
        isAutoReturnEnabled: isAutoReturnEnabled,
        setAutoReturnEnabled: setAutoReturnEnabled,
        stopWatch: stopWatch,
        detectExternalAppOpen: detectExternalAppOpen,
        getTvInputs: getTvInputs,
        switchToSource: switchToSource,
        openTvSettings: openTvSettings,
        noteCurrentChannel: noteCurrentChannel,
        hideLauncher: hideLauncher,
        fetchAmbientWeather: fetchAmbientWeather,
        isNightHours: isNightHours,
        getAboutTvInfo: getAboutTvInfo
    };
}(window));
