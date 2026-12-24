(function (global) {
    'use strict';

    var AppStore = global.QuietCinemaApps;

    // Must match the focused-tile transform in style.css
    var TILE_LIFT_PX = 14;
    var TILE_SCALE = 1.05;
    var ACCENT_HEX = '#F2F5FA';
    var ACCENT_RGB = '242, 245, 250';

    var TOPBAR_ITEMS = [
        {
            id: 'inputs',
            kicker: 'Sources',
            title: 'Inputs & HDMI',
            hint: 'Switch directly to HDMI consoles, streamers, or Live TV'
        },
        {
            id: 'ambient',
            kicker: 'Panel Care',
            title: 'Ambient Screen',
            hint: 'Start your screensaver — choose a style in Customize'
        },
        {
            id: 'settings',
            kicker: 'System',
            title: 'TV Settings',
            hint: 'Open Samsung Picture, Sound, Bluetooth & Device Care settings'
        },
        {
            id: 'customize',
            kicker: 'Launcher',
            title: 'Customize',
            hint: 'Configure Night Dimmer, Ambient timer, app order & Tizen bloatware filter'
        }
    ];

    var AMBIENT_DRIFT_POINTS = [
        [0, 0], [68, -42], [-72, 38], [54, 48], [-64, -46],
        [82, 12], [-80, -14], [24, -56], [-28, 54]
    ];

    var NIGHT_DIM_CYCLE = ['auto', 'dim', 'midnight', 'off'];
    var AMBIENT_TIMEOUT_CYCLE = [3, 5, 10, 15, 30, 0];

    /* ---------- Screensaver styles ---------- */

    var SHUFFLE_ICON =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line>' +
        '<polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line>' +
        '<line x1="4" y1="4" x2="9" y2="9"></line></svg>';

    var SAVER_STYLES = [
        {
            id: 'classic', name: 'Classic Clock', desc: 'Quiet drifting clock on black',
            thumb: '<span class="thumb-time">12:00</span><span class="thumb-date">Wednesday</span>'
        },
        {
            id: 'aurora', name: 'Aurora', desc: 'Slow northern-lights colour drift',
            thumb: '<i class="ta ta-1"></i><i class="ta ta-2"></i><i class="ta ta-3"></i><span class="thumb-time">12:00</span>'
        },
        {
            id: 'fireplace', name: 'Fireplace', desc: 'Full-width living flames & sparks',
            thumb: '<i class="tfp-glow"></i><i class="tfp-fl tfp-fl-1"></i><i class="tfp-fl tfp-fl-2"></i>' +
                '<i class="tfp-fl tfp-fl-3"></i><i class="tfp-fl tfp-fl-4"></i><i class="tfp-fl tfp-fl-5"></i>' +
                '<span class="thumb-time">12:00</span>'
        },
        {
            id: 'words', name: 'Word Clock', desc: 'The time, spelled out in light',
            thumb: '<span class="tw"><b>IT</b>L<b>IS</b>ASAMPM</span><span class="tw"><b>HALF</b>STENFTO</span>' +
                '<span class="tw"><b>PAST</b>ERUNINE</span><span class="tw"><b>TEN</b>SEOCLOCK</span>'
        },
        {
            id: 'stars', name: 'Night Sky', desc: 'Drifting stars & shooting stars',
            thumb: '<i class="ts-shoot"></i><span class="thumb-time">12:00</span>'
        },
        {
            id: 'bounce', name: 'Retro Bounce', desc: 'Will it ever hit the corner?',
            thumb: '<i class="tb-path"></i><span class="tb-box">QUIET CINEMA</span>'
        },
        {
            id: 'showing', name: 'Now Showing', desc: 'Theatre marquee with chasing bulbs',
            thumb: '<span class="tm-sign"><small>NOW SHOWING</small><span class="thumb-time">12:00</span></span>'
        },
        {
            id: 'flip', name: 'Flip Clock', desc: 'Classic split-flap cinema clock',
            thumb: '<span class="tf-pair"><span class="tf-card"><span class="thumb-hour">12</span></span>' +
                '<span class="tf-card"><span class="thumb-min">00</span></span></span>'
        },
        {
            id: 'shuffle', name: 'Shuffle', desc: 'A different style every time',
            thumb: '<i class="tsh tsh-1"></i><i class="tsh tsh-2"></i><i class="tsh tsh-3"></i><i class="tsh tsh-4"></i>' +
                '<span class="tsh-icon">' + SHUFFLE_ICON + '</span>'
        }
    ];

    // Classic 11×10 English word-clock layout
    var WORD_ROWS = [
        'ITLISASAMPM',
        'ACQUARTERDC',
        'TWENTYFIVEX',
        'HALFSTENFTO',
        'PASTERUNINE',
        'ONESIXTHREE',
        'FOURFIVETWO',
        'EIGHTELEVEN',
        'SEVENTWELVE',
        'TENSEOCLOCK'
    ];

    // [row, startCol, length]
    var WORDS = {
        IT: [0, 0, 2], IS: [0, 3, 2], A: [0, 5, 1], AM: [0, 7, 2], PM: [0, 9, 2],
        QUARTER: [1, 2, 7], TWENTY: [2, 0, 6], FIVE_M: [2, 6, 4],
        HALF: [3, 0, 4], TEN_M: [3, 5, 3], TO: [3, 9, 2], PAST: [4, 0, 4],
        H9: [4, 7, 4], H1: [5, 0, 3], H6: [5, 3, 3], H3: [5, 6, 5],
        H4: [6, 0, 4], H5: [6, 4, 4], H2: [6, 8, 3], H8: [7, 0, 5], H11: [7, 5, 6],
        H7: [8, 0, 5], H12: [8, 5, 6], H10: [9, 0, 3], OCLOCK: [9, 5, 6]
    };

    var BOUNCE_COLORS = [
        '232, 197, 137', '226, 85, 85', '86, 181, 232', '76, 199, 122',
        '169, 112, 255', '244, 117, 33', '78, 154, 245', '240, 240, 240'
    ];
    var TEMP_UNIT_CYCLE = ['auto', 'F', 'C', 'off'];

    var state = {
        apps: [],
        prefs: AppStore.loadPrefs(),
        weather: null,
        aboutTvText: '',
        visibleApps: [],
        tileEls: [],
        tileRects: [],
        railScrollX: 0,
        viewportWidth: 0,
        topbarButtons: [],
        topbarIndex: 0,
        focusZone: 'rail', // 'rail' | 'topbar'
        focusedIndex: 0,
        prevFocusedIndex: -1,
        arrangeMode: false,
        launching: false,
        launchStartedAt: 0,
        lastBackHandledAt: 0,
        lastResumeAt: 0,
        customSeq: 0,
        ambientActive: false,
        ambientDriftIndex: 0,
        ambientStyle: 'classic',
        lastShuffleStyle: '',
        bounce: null,
        fireplace: null,
        starsBuilt: false,
        wordCells: null,
        lastInteractionAt: Date.now(),
        lastWeatherCheckAt: 0,
        lastWeatherAttemptAt: 0,
        lastHeroKey: '',
        heroFlip: false,
        marqueeFlip: false,
        washFlip: false,
        hasPlayedIntro: false,
        activeModal: null, // null | 'customize' | 'inputs'
        modalFocusedEl: null,
        scannedApps: [],
        scanMeta: { systemFiltered: 0, bloatFiltered: 0 },
        showBloatInScan: false,
        customizeSection: 'rail', // 'rail' | 'prefs' | 'add'
        sectionFocus: {},
        detectedInputs: [],
        toastTimer: null,
        curtainTimer: null,
        launchTimer: null
    };

    var dom = {};

    function cacheDom() {
        dom.launcher = document.getElementById('app');
        dom.washA = document.getElementById('wash-a');
        dom.washB = document.getElementById('wash-b');
        dom.nightVeil = document.getElementById('night-veil');
        dom.dateDisplay = document.getElementById('date-display');
        dom.weatherDisplay = document.getElementById('weather-display');
        dom.clockTime = document.getElementById('clock-time');
        dom.clockPeriod = document.getElementById('clock-period');
        dom.inputsBtn = document.getElementById('inputs-btn');
        dom.ambientBtn = document.getElementById('ambient-btn');
        dom.tvSettingsBtn = document.getElementById('tv-settings-btn');
        dom.customizeBtn = document.getElementById('customize-btn');
        dom.marqueeA = document.getElementById('marquee-a');
        dom.marqueeB = document.getElementById('marquee-b');
        dom.heroReadout = document.getElementById('hero-readout');
        dom.heroCategory = document.getElementById('hero-category');
        dom.heroTitle = document.getElementById('hero-title');
        dom.heroHint = document.getElementById('hero-hint');
        dom.railViewport = document.getElementById('rail-viewport');
        dom.railTrack = document.getElementById('rail-track');
        dom.appRail = document.getElementById('app-rail');
        dom.focusFrame = document.getElementById('focus-frame');
        dom.curtain = document.getElementById('curtain');
        dom.curtainMark = document.getElementById('curtain-mark');
        dom.curtainLabel = document.getElementById('curtain-label');

        // Ambient screen
        dom.ambientScreen = document.getElementById('ambient-screen');
        dom.ambientCard = document.getElementById('ambient-card');
        dom.ambientKicker = document.getElementById('ambient-kicker');
        dom.ambientTime = document.getElementById('ambient-time');
        dom.ambientPeriod = document.getElementById('ambient-period');
        dom.ambientMeta = document.getElementById('ambient-meta');
        dom.wordClock = document.getElementById('word-clock');
        dom.wordGrid = document.getElementById('word-grid');
        dom.wordDots = document.getElementById('word-dots');
        dom.bounceBox = document.getElementById('bounce-box');
        dom.bounceTime = document.getElementById('bounce-time');
        dom.bouncePeriod = document.getElementById('bounce-period');
        dom.showingSign = document.getElementById('showing-sign');
        dom.showingTime = document.getElementById('showing-time');
        dom.showingPeriod = document.getElementById('showing-period');
        dom.showingMeta = document.getElementById('showing-meta');
        dom.flipClock = document.getElementById('flip-clock');
        dom.flipHour = document.getElementById('flip-hour');
        dom.flipMin = document.getElementById('flip-min');
        dom.flipPeriod = document.getElementById('flip-period');
        dom.flipMeta = document.getElementById('flip-meta');
        dom.starsFar = document.getElementById('stars-far');
        dom.starsMid = document.getElementById('stars-mid');
        dom.starsNear = document.getElementById('stars-near');
        dom.fireplaceCanvas = document.getElementById('fireplace-canvas');

        // Inputs modal
        dom.inputsModal = document.getElementById('inputs-modal');
        dom.inputsList = document.getElementById('inputs-list');
        dom.closeInputsBtn = document.getElementById('close-inputs-btn');

        // Customize modal
        dom.modal = document.getElementById('customize-modal');
        dom.manageList = document.getElementById('manage-list');
        dom.autoReturnToggleBtn = document.getElementById('autoreturn-toggle-btn');
        dom.sortOrderBtn = document.getElementById('sort-order-btn');
        dom.nightDimBtn = document.getElementById('night-dim-btn');
        dom.ambientTimeoutBtn = document.getElementById('ambient-timeout-btn');
        dom.saverGrid = document.getElementById('saver-grid');
        dom.saverPreviewBtn = document.getElementById('saver-preview-btn');
        dom.navSaverSub = document.getElementById('nav-saver-sub');
        dom.weatherUnitBtn = document.getElementById('weather-unit-btn');
        dom.scanAppsBtn = document.getElementById('scan-apps-btn');
        dom.resetDefaultsBtn = document.getElementById('reset-defaults-btn');
        dom.closeModalBtn = document.getElementById('close-modal-btn');
        dom.customNameInput = document.getElementById('custom-name-input');
        dom.customIdInput = document.getElementById('custom-id-input');
        dom.addCustomBtn = document.getElementById('add-custom-btn');
        dom.scanEmpty = document.getElementById('scan-empty');
        dom.navItems = dom.modal.querySelectorAll('.nav-item');
        dom.sectionPanels = dom.modal.querySelectorAll('.settings-section');
        dom.navRailCount = document.getElementById('nav-rail-count');
        dom.remoteDiagram = document.getElementById('remote-diagram');
        dom.settingsNightBadge = document.getElementById('settings-night-badge');
        dom.shortcutRows = dom.modal.querySelectorAll('.shortcut-row');
        dom.scanHeadingText = document.getElementById('scan-heading-text');
        dom.toggleBloatBtn = document.getElementById('toggle-bloat-btn');
        dom.scanResults = document.getElementById('scan-results');
        dom.aboutTvReadout = document.getElementById('about-tv-readout');
        dom.toast = document.getElementById('toast');

        state.topbarButtons = [dom.inputsBtn, dom.ambientBtn, dom.tvSettingsBtn, dom.customizeBtn];
    }

    function computeVisibleApps() {
        var visible = [];
        for (var i = 0; i < state.apps.length; i += 1) {
            if (state.apps[i].visible !== false) {
                visible.push(state.apps[i]);
            }
        }
        if (state.prefs.sortOrder === 'recent' && !state.arrangeMode) {
            visible.sort(function (a, b) {
                return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0);
            });
        }
        state.visibleApps = visible;
        return visible;
    }

    function noteUserActivity() {
        state.lastInteractionAt = Date.now();
    }

    /* ---------- Clock, Weather, Night Dimmer & Status Footer ---------- */

    function updateClock() {
        var now = new Date();
        var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        var months = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
        ];

        var dateStr = days[now.getDay()] + ', ' + months[now.getMonth()] + ' ' + now.getDate();
        dom.dateDisplay.textContent = dateStr;

        var hours = now.getHours();
        var displayHour = hours % 12 || 12;
        var minutes = now.getMinutes();
        var timeStr = displayHour + ':' + (minutes < 10 ? '0' + minutes : minutes);
        var periodStr = hours >= 12 ? 'PM' : 'AM';

        dom.clockTime.textContent = timeStr;
        dom.clockPeriod.textContent = periodStr;

        if (state.ambientActive) {
            renderAmbientClock(now, timeStr, periodStr, dateStr);
        }

        if (state.activeModal === 'customize' && dom.saverGrid) {
            var thumbTimes = dom.saverGrid.querySelectorAll('.thumb-time');
            for (var t = 0; t < thumbTimes.length; t += 1) {
                thumbTimes[t].textContent = timeStr;
            }
            var thumbHour = dom.saverGrid.querySelector('.thumb-hour');
            var thumbMin = dom.saverGrid.querySelector('.thumb-min');
            var thumbDate = dom.saverGrid.querySelector('.thumb-date');
            if (thumbHour) { thumbHour.textContent = displayHour < 10 ? '0' + displayHour : String(displayHour); }
            if (thumbMin) { thumbMin.textContent = minutes < 10 ? '0' + minutes : String(minutes); }
            if (thumbDate) { thumbDate.textContent = days[now.getDay()]; }
        }
    }

    function renderWeather() {
        if (!state.weather || state.prefs.tempUnit === 'off') {
            dom.weatherDisplay.classList.add('is-hidden');
            dom.weatherDisplay.textContent = '';
            dom.ambientKicker.textContent = 'QUIET CINEMA';
            return;
        }
        var label = state.weather.temp + state.weather.unitSymbol + ' · ' + state.weather.condition;
        dom.weatherDisplay.textContent = label;
        dom.weatherDisplay.classList.remove('is-hidden');
        dom.ambientKicker.textContent = label;
    }

    function refreshWeatherIfDue(force) {
        if (document.hidden) {
            return;
        }
        var now = Date.now();
        if (state.prefs.tempUnit === 'off') {
            state.weather = null;
            renderWeather();
            applyNightDimmer();
            syncPreferenceButtons();
            return;
        }
        if (!force && state.lastWeatherCheckAt && (now - state.lastWeatherCheckAt < 20 * 60 * 1000)) {
            return;
        }
        if (!force && state.lastWeatherAttemptAt && (now - state.lastWeatherAttemptAt < 60 * 1000)) {
            return;
        }
        state.lastWeatherAttemptAt = now;
        AppStore.fetchAmbientWeather(state.prefs.tempUnit, function (w) {
            if (w) {
                state.weather = w;
                state.lastWeatherCheckAt = Date.now();
            }
            renderWeather();
            applyNightDimmer();
            syncPreferenceButtons();
        });
    }

    function applyNightDimmer() {
        var mode = state.prefs.nightDim || 'auto';
        dom.nightVeil.classList.remove('is-dim');
        dom.nightVeil.classList.remove('is-midnight');

        if (mode === 'dim') {
            dom.nightVeil.classList.add('is-dim');
        } else if (mode === 'midnight') {
            dom.nightVeil.classList.add('is-midnight');
        } else if (mode === 'auto' && AppStore.isNightHours(state.prefs.tempUnit)) {
            dom.nightVeil.classList.add('is-dim');
        }
    }

    function formatNightDimLabel(mode) {
        if (mode === 'dim') { return 'Dim'; }
        if (mode === 'midnight') { return 'Midnight'; }
        if (mode === 'off') { return 'Off'; }
        return 'Auto';
    }

    function formatAmbientLabel(mins) {
        return mins > 0 ? (mins + ' min') : 'Off';
    }

    function formatTempUnitLabel(u) {
        if (u === 'F') { return '°F'; }
        if (u === 'C') { return '°C'; }
        if (u === 'off') { return 'Off'; }
        return 'Auto';
    }

    function setPrefRow(btn, valueText, isOn) {
        var valueEl = btn.querySelector('.pref-value-text');
        if (valueEl) {
            valueEl.textContent = valueText;
        }
        btn.classList.toggle('is-on', !!isOn);
    }

    function syncPreferenceButtons() {
        var nightActive = dom.nightVeil.classList.contains('is-dim') || dom.nightVeil.classList.contains('is-midnight');
        if (dom.settingsNightBadge) {
            dom.settingsNightBadge.classList.toggle('is-hidden', !nightActive);
        }

        var armed = AppStore.isAutoReturnEnabled();
        setPrefRow(dom.autoReturnToggleBtn, armed ? 'On' : 'Off', armed);

        var isRecent = state.prefs.sortOrder === 'recent';
        setPrefRow(dom.sortOrderBtn, isRecent ? 'Recent First' : 'Custom', isRecent);

        var nightLabel = formatNightDimLabel(state.prefs.nightDim);
        if (state.prefs.nightDim === 'auto' && nightActive) {
            nightLabel = 'Auto · Active';
        }
        setPrefRow(dom.nightDimBtn, nightLabel, state.prefs.nightDim !== 'off');
        setPrefRow(dom.ambientTimeoutBtn, formatAmbientLabel(state.prefs.ambientMinutes), state.prefs.ambientMinutes > 0);
        setPrefRow(dom.weatherUnitBtn, formatTempUnitLabel(state.prefs.tempUnit), state.prefs.tempUnit !== 'off');
        syncSaverSelection();
    }

    function showToast(message, durationMs) {
        if (state.toastTimer) {
            clearTimeout(state.toastTimer);
        }
        dom.toast.textContent = message;
        dom.toast.classList.remove('is-hidden');
        state.toastTimer = setTimeout(function () {
            dom.toast.classList.add('is-hidden');
        }, durationMs || 2400);
    }

    /* ---------- Ambient Screensaver ---------- */

    function getSaverStyle(id) {
        for (var i = 0; i < SAVER_STYLES.length; i += 1) {
            if (SAVER_STYLES[i].id === id) {
                return SAVER_STYLES[i];
            }
        }
        return SAVER_STYLES[0];
    }

    function resolveSaverStyle() {
        var pref = getSaverStyle(state.prefs.screensaver).id;
        if (pref !== 'shuffle') {
            return pref;
        }
        var pool = [];
        for (var i = 0; i < SAVER_STYLES.length; i += 1) {
            var id = SAVER_STYLES[i].id;
            if (id !== 'shuffle' && id !== state.lastShuffleStyle) {
                pool.push(id);
            }
        }
        var pick = pool[Math.floor(Math.random() * pool.length)];
        state.lastShuffleStyle = pick;
        return pick;
    }

    function renderAmbientClock(now, timeStr, periodStr, dateStr) {
        var style = state.ambientStyle;
        if (style === 'words') {
            renderWordClock(now);
        } else if (style === 'bounce') {
            dom.bounceTime.textContent = timeStr;
            dom.bouncePeriod.textContent = periodStr;
        } else if (style === 'showing') {
            dom.showingTime.textContent = timeStr;
            dom.showingPeriod.textContent = periodStr;
            var meta = dateStr;
            if (state.weather && state.prefs.tempUnit !== 'off') {
                meta += '  ·  ' + state.weather.temp + state.weather.unitSymbol + ' ' + state.weather.condition;
            }
            dom.showingMeta.textContent = meta;
        } else if (style === 'flip') {
            var h = now.getHours() % 12 || 12;
            var m = now.getMinutes();
            var hStr = h < 10 ? '0' + h : String(h);
            var mStr = m < 10 ? '0' + m : String(m);
            if (dom.flipHour.textContent !== hStr) {
                dom.flipHour.textContent = hStr;
                triggerFlipPulse(dom.flipHour.parentNode);
            }
            if (dom.flipMin.textContent !== mStr) {
                dom.flipMin.textContent = mStr;
                triggerFlipPulse(dom.flipMin.parentNode);
            }
            dom.flipPeriod.textContent = periodStr;
            var fMeta = dateStr;
            if (state.weather && state.prefs.tempUnit !== 'off') {
                fMeta += '  ·  ' + state.weather.temp + state.weather.unitSymbol + ' ' + state.weather.condition;
            }
            dom.flipMeta.textContent = fMeta;
        } else {
            dom.ambientTime.textContent = timeStr;
            dom.ambientPeriod.textContent = periodStr;
            dom.ambientMeta.textContent = dateStr;
        }
    }

    /* Word clock */

    function buildWordGrid() {
        if (state.wordCells) {
            return;
        }
        state.wordCells = [];
        var frag = document.createDocumentFragment();
        for (var r = 0; r < WORD_ROWS.length; r += 1) {
            var rowCells = [];
            for (var c = 0; c < WORD_ROWS[r].length; c += 1) {
                var cell = document.createElement('span');
                cell.className = 'word-cell';
                cell.textContent = WORD_ROWS[r].charAt(c);
                frag.appendChild(cell);
                rowCells.push(cell);
            }
            state.wordCells.push(rowCells);
        }
        dom.wordGrid.appendChild(frag);
    }

    function renderWordClock(now) {
        buildWordGrid();
        var minutes = now.getMinutes();
        var hours = now.getHours();
        var m5 = Math.floor(minutes / 5) * 5;
        var lit = ['IT', 'IS'];
        var periodKey = hours >= 12 ? 'PM' : 'AM';
        var hourWord = hours;

        if (m5 > 30) {
            hourWord += 1;
        }
        hourWord = hourWord % 12 || 12;

        var phrases = {
            0: ['OCLOCK'], 5: ['FIVE_M', 'PAST'], 10: ['TEN_M', 'PAST'], 15: ['A', 'QUARTER', 'PAST'],
            20: ['TWENTY', 'PAST'], 25: ['TWENTY', 'FIVE_M', 'PAST'], 30: ['HALF', 'PAST'],
            35: ['TWENTY', 'FIVE_M', 'TO'], 40: ['TWENTY', 'TO'], 45: ['A', 'QUARTER', 'TO'],
            50: ['TEN_M', 'TO'], 55: ['FIVE_M', 'TO']
        };
        lit = lit.concat(phrases[m5]);
        lit.push('H' + hourWord);

        var r, c, k;
        for (r = 0; r < state.wordCells.length; r += 1) {
            for (c = 0; c < state.wordCells[r].length; c += 1) {
                state.wordCells[r][c].className = 'word-cell';
            }
        }
        for (k = 0; k < lit.length; k += 1) {
            var w = WORDS[lit[k]];
            for (c = w[1]; c < w[1] + w[2]; c += 1) {
                state.wordCells[w[0]][c].className = 'word-cell is-lit';
            }
        }
        var pw = WORDS[periodKey];
        for (c = pw[1]; c < pw[1] + pw[2]; c += 1) {
            state.wordCells[pw[0]][c].className = 'word-cell is-period';
        }

        // One dot per extra minute past the 5-minute mark
        var dots = dom.wordDots.children;
        for (k = 0; k < dots.length; k += 1) {
            dots[k].className = k < (minutes % 5) ? 'is-lit' : '';
        }
    }

    /* Night sky: star fields drawn once as box-shadows, then only GPU-translated */

    function makeStarShadows(count, alphaMin, alphaMax) {
        var parts = [];
        for (var i = 0; i < count; i += 1) {
            var x = (Math.random() * 100).toFixed(2);
            var y = (Math.random() * 100).toFixed(2);
            var a = (alphaMin + Math.random() * (alphaMax - alphaMin)).toFixed(2);
            var tint = Math.random() < 0.18 ? '255, 226, 180' : (Math.random() < 0.25 ? '190, 214, 255' : '255, 255, 255');
            var color = 'rgba(' + tint + ', ' + a + ')';
            // Repeat each star one screen lower so the upward scroll loops seamlessly
            parts.push(x + 'vw ' + y + 'vh 0 0 ' + color);
            parts.push(x + 'vw ' + (Number(y) + 100).toFixed(2) + 'vh 0 0 ' + color);
        }
        return parts.join(', ');
    }

    function buildStars() {
        if (state.starsBuilt) {
            return;
        }
        state.starsBuilt = true;
        dom.starsFar.style.boxShadow = makeStarShadows(220, 0.25, 0.55);
        dom.starsMid.style.boxShadow = makeStarShadows(90, 0.4, 0.75);
        dom.starsNear.style.boxShadow = makeStarShadows(36, 0.6, 0.95);
    }

    /* Fireplace: lightweight GPU-upscaled Tesla-style fluid flame curtain using pre-rendered offscreen sprites */

    function makeRadialSprite(size, stops) {
        var c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        var g = c.getContext('2d');
        var half = size / 2;
        var grad = g.createRadialGradient(half, half, 0, half, half, half);
        for (var i = 0; i < stops.length; i += 1) {
            grad.addColorStop(stops[i][0], stops[i][1]);
        }
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        return c;
    }

    function stopFireplace() {
        if (state.fireplace && state.fireplace.raf) {
            cancelAnimationFrame(state.fireplace.raf);
        }
        state.fireplace = null;
    }

    function startFireplace() {
        stopFireplace();
        var canvas = dom.fireplaceCanvas;
        if (!canvas || !canvas.getContext) {
            return;
        }
        var ctx = canvas.getContext('2d');
        var CW = 480;
        var CH = 270;
        if (canvas.width !== CW) { canvas.width = CW; }
        if (canvas.height !== CH) { canvas.height = CH; }

        if (!state.fireSprites) {
            state.fireSprites = {
                hot: makeRadialSprite(64, [
                    [0, 'rgba(255, 240, 165, 1)'],
                    [0.45, 'rgba(255, 164, 46, 0.52)'],
                    [1, 'rgba(200, 40, 6, 0)']
                ]),
                mid: makeRadialSprite(64, [
                    [0, 'rgba(255, 142, 24, 1)'],
                    [0.48, 'rgba(225, 58, 8, 0.46)'],
                    [1, 'rgba(130, 14, 2, 0)']
                ]),
                cool: makeRadialSprite(64, [
                    [0, 'rgba(210, 44, 6, 1)'],
                    [0.5, 'rgba(135, 18, 3, 0.42)'],
                    [1, 'rgba(70, 6, 1, 0)']
                ]),
                spark: makeRadialSprite(16, [
                    [0, 'rgba(255, 245, 200, 1)'],
                    [0.4, 'rgba(255, 138, 34, 0.65)'],
                    [1, 'rgba(220, 48, 8, 0)']
                ])
            };
        }
        var sprites = state.fireSprites;

        // Pre-compute static background gradients once per session (zero per-frame gradient allocations)
        var wallGlow = ctx.createLinearGradient(0, CH, 0, CH * 0.16);
        wallGlow.addColorStop(0, 'rgba(218, 72, 12, 0.40)');
        wallGlow.addColorStop(0.32, 'rgba(148, 34, 6, 0.20)');
        wallGlow.addColorStop(0.66, 'rgba(64, 11, 3, 0.06)');
        wallGlow.addColorStop(1, 'rgba(3, 2, 2, 0)');

        var bedGlow = ctx.createLinearGradient(0, CH, 0, CH - 38);
        bedGlow.addColorStop(0, 'rgba(255, 188, 78, 0.40)');
        bedGlow.addColorStop(0.45, 'rgba(232, 74, 14, 0.18)');
        bedGlow.addColorStop(1, 'rgba(130, 16, 3, 0)');

        var streams = [];
        var flames = [];
        var embers = [];
        var i;

        function edgeWeight(x) {
            var u = (x / CW) * 2 - 1;
            return Math.max(0.32, 1 - Math.pow(Math.abs(u), 2.3) * 0.64);
        }

        var streamCount = 18;
        for (i = 0; i < streamCount; i += 1) {
            var sx = ((i + 0.5) / streamCount) * CW;
            streams.push({
                x: sx,
                weight: edgeWeight(sx),
                freq: 1.3 + Math.random() * 1.5,
                phase: Math.random() * Math.PI * 2,
                sway: 10 + Math.random() * 14,
                burstFreq: 0.7 + Math.random() * 1.1,
                burstPhase: Math.random() * Math.PI * 2
            });
        }

        var fp = { last: 0, t: Math.random() * 50, raf: null };
        state.fireplace = fp;

        function resetFlame(p, randomizeLife) {
            var st = streams[Math.floor(Math.random() * streams.length)];
            var burst = 0.78 + 0.34 * Math.sin(fp.t * st.burstFreq + st.burstPhase);
            var wgt = st.weight * burst;
            p.stream = st;
            p.baseX = st.x + (Math.random() - 0.5) * 18;
            p.y = CH + 10 + (Math.random() - 0.5) * 10;
            p.r = (14 + Math.random() * 18) * (0.72 + st.weight * 0.44);
            p.vy = (60 + Math.random() * 74) * (0.68 + wgt * 0.58);
            p.phase = Math.random() * Math.PI * 2;
            p.maxLife = (0.95 + Math.random() * 0.95) * (0.72 + wgt * 0.44);
            p.age = randomizeLife ? Math.random() * p.maxLife : 0;
            p.heat = Math.min(1.15, wgt);
            if (randomizeLife) {
                p.y -= p.vy * 0.92 * p.age;
            }
            return p;
        }

        for (i = 0; i < 88; i += 1) {
            flames.push(resetFlame({}, true));
        }

        for (i = 0; i < 36; i += 1) {
            embers.push({
                x: Math.random() * CW,
                y: CH - Math.random() * 200,
                vx: (Math.random() - 0.5) * 14,
                vy: 18 + Math.random() * 40,
                size: 1.4 + Math.random() * 2.2,
                phase: Math.random() * Math.PI * 2,
                life: Math.random()
            });
        }

        function step(ts) {
            if (state.fireplace !== fp || !state.ambientActive) {
                return;
            }
            var dt = fp.last ? Math.min(ts - fp.last, 64) / 1000 : 0.016;
            fp.last = ts;
            fp.t += dt;

            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#030202';
            ctx.fillRect(0, 0, CW, CH);

            var flicker = 0.92 + 0.08 * Math.sin(fp.t * 3.6) * Math.cos(fp.t * 2.2);

            ctx.globalAlpha = flicker;
            ctx.fillStyle = wallGlow;
            ctx.fillRect(0, 0, CW, CH);

            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = bedGlow;
            ctx.fillRect(0, CH - 38, CW, 40);

            var k, p, st, prog, env, rw, rh, gx, alpha, img;
            for (k = 0; k < flames.length; k += 1) {
                p = flames[k];
                p.age += dt;
                if (p.age >= p.maxLife) {
                    resetFlame(p, false);
                }
                st = p.stream;
                prog = p.age / p.maxLife;
                p.y -= p.vy * (0.78 + prog * 0.62) * dt;

                gx = p.baseX +
                    Math.sin(fp.t * st.freq - prog * 4.8 + st.phase) * st.sway * Math.pow(prog, 0.85) +
                    Math.sin(fp.t * 3.1 - prog * 6.5 + p.phase) * 4.5 * prog;

                env = Math.sin(Math.min(1, prog * 3.6) * 1.5708) * Math.pow(1 - prog, 1.08);
                rw = p.r * (1 - prog * 0.72) * 2;
                rh = p.r * (1.28 + prog * 0.75) * (1 - prog * 0.28) * 2;
                alpha = env * (0.20 + 0.19 * p.heat) * flicker;

                if (alpha > 0.008 && rw > 2) {
                    img = prog < 0.30 ? sprites.hot : (prog < 0.65 ? sprites.mid : sprites.cool);
                    ctx.globalAlpha = alpha;
                    ctx.drawImage(img, gx - rw * 0.5, p.y - rh * 0.5, rw, rh);
                }
            }

            for (k = 0; k < embers.length; k += 1) {
                var em = embers[k];
                em.y -= em.vy * dt;
                em.x += (em.vx + Math.sin(fp.t * 2.2 + em.phase) * 10) * dt;
                em.life += dt * (0.17 + em.vy * 0.0044);
                if (em.life >= 1 || em.y < 8) {
                    em.x = CW * 0.04 + Math.random() * (CW * 0.92);
                    em.y = CH - Math.random() * 14;
                    em.vx = (Math.random() - 0.5) * 14;
                    em.vy = 18 + Math.random() * 40;
                    em.size = 1.4 + Math.random() * 2.2;
                    em.life = 0;
                }
                var eAlpha = Math.sin(em.life * Math.PI) * (0.62 + 0.38 * Math.sin(fp.t * 8 + em.phase));
                if (eAlpha > 0.04) {
                    ctx.globalAlpha = Math.min(1, eAlpha);
                    ctx.drawImage(sprites.spark, em.x - em.size, em.y - em.size, em.size * 2, em.size * 2);
                }
            }

            ctx.globalAlpha = 1;
            fp.raf = requestAnimationFrame(step);
        }

        fp.raf = requestAnimationFrame(step);
    }

    /* Retro bounce */

    function stopBounce() {
        if (state.bounce && state.bounce.raf) {
            cancelAnimationFrame(state.bounce.raf);
        }
        if (state.bounce && state.bounce.cornerTimer) {
            clearTimeout(state.bounce.cornerTimer);
        }
        state.bounce = null;
        dom.bounceBox.classList.remove('is-corner');
    }

    function setBounceColor(b) {
        b.colorIdx = (b.colorIdx + 1 + Math.floor(Math.random() * (BOUNCE_COLORS.length - 1))) % BOUNCE_COLORS.length;
        dom.bounceBox.style.setProperty('--bounce-rgb', BOUNCE_COLORS[b.colorIdx]);
    }

    function startBounce() {
        stopBounce();
        var box = dom.bounceBox;
        var W = global.innerWidth;
        var H = global.innerHeight;
        var bw = box.offsetWidth;
        var bh = box.offsetHeight;
        var speed = Math.max(90, W * 0.07); // px per second

        var b = {
            x: Math.random() * Math.max(1, W - bw),
            y: Math.random() * Math.max(1, H - bh),
            vx: Math.random() < 0.5 ? speed : -speed,
            vy: (Math.random() < 0.5 ? 1 : -1) * speed * 0.72,
            colorIdx: 0,
            last: 0,
            raf: null,
            cornerTimer: null
        };
        state.bounce = b;
        setBounceColor(b);

        function step(ts) {
            if (state.bounce !== b || !state.ambientActive) {
                return;
            }
            var dt = b.last ? Math.min(ts - b.last, 64) / 1000 : 0;
            b.last = ts;

            var maxX = global.innerWidth - bw;
            var maxY = global.innerHeight - bh;
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            var hitX = false;
            var hitY = false;
            if (b.x <= 0) { b.x = 0; b.vx = Math.abs(b.vx); hitX = true; }
            if (b.x >= maxX) { b.x = maxX; b.vx = -Math.abs(b.vx); hitX = true; }
            if (b.y <= 0) { b.y = 0; b.vy = Math.abs(b.vy); hitY = true; }
            if (b.y >= maxY) { b.y = maxY; b.vy = -Math.abs(b.vy); hitY = true; }

            if (hitX || hitY) {
                setBounceColor(b);
            }
            // Within a few pixels of both walls counts as the legendary corner hit
            var nearX = b.x < 6 || b.x > maxX - 6;
            var nearY = b.y < 6 || b.y > maxY - 6;
            if ((hitX && nearY) || (hitY && nearX)) {
                box.classList.remove('is-corner');
                void box.offsetWidth;
                box.classList.add('is-corner');
                clearTimeout(b.cornerTimer);
                b.cornerTimer = setTimeout(function () {
                    box.classList.remove('is-corner');
                }, 1600);
            }

            box.style.transform = 'translate3d(' + b.x.toFixed(1) + 'px, ' + b.y.toFixed(1) + 'px, 0)';
            b.raf = requestAnimationFrame(step);
        }

        box.style.transform = 'translate3d(' + b.x + 'px, ' + b.y + 'px, 0)';
        b.raf = requestAnimationFrame(step);
    }

    function triggerFlipPulse(tileEl) {
        if (!tileEl) {
            return;
        }
        tileEl.classList.remove('is-flipping');
        void tileEl.offsetWidth;
        tileEl.classList.add('is-flipping');
    }

    /* Lifecycle */

    function getDriftTarget() {
        if (state.ambientStyle === 'words') {
            return dom.wordClock;
        }
        if (state.ambientStyle === 'showing') {
            return dom.showingSign;
        }
        if (state.ambientStyle === 'flip') {
            return dom.flipClock;
        }
        if (state.ambientStyle === 'bounce') {
            return null; // already roams the whole panel
        }
        return dom.ambientCard;
    }

    function shiftAmbientCard() {
        var target = getDriftTarget();
        if (!target) {
            return;
        }
        var pt = AMBIENT_DRIFT_POINTS[state.ambientDriftIndex % AMBIENT_DRIFT_POINTS.length];
        state.ambientDriftIndex += 1;
        target.style.transform = 'translate3d(' + pt[0] + 'px, ' + pt[1] + 'px, 0)';
    }

    function enterAmbient() {
        if (state.ambientActive || document.hidden) {
            return;
        }
        if (state.arrangeMode) {
            setArrangeMode(false, true);
        }
        if (state.toastTimer) {
            clearTimeout(state.toastTimer);
            state.toastTimer = null;
        }
        dom.toast.classList.add('is-hidden');
        state.ambientActive = true;
        state.ambientDriftIndex = 0;
        state.ambientStyle = resolveSaverStyle();
        dom.ambientScreen.setAttribute('data-style', state.ambientStyle);
        if (state.ambientStyle === 'stars') {
            buildStars();
        }
        updateClock();
        renderWeather();
        shiftAmbientCard();
        dom.ambientScreen.classList.add('is-active');
        if (state.ambientStyle === 'bounce') {
            startBounce();
        } else if (state.ambientStyle === 'fireplace') {
            startFireplace();
        }
    }

    function exitAmbient() {
        if (!state.ambientActive) {
            return false;
        }
        state.ambientActive = false;
        stopBounce();
        stopFireplace();
        dom.ambientScreen.classList.remove('is-active');
        noteUserActivity();
        updateClock();
        return true;
    }

    /* Settings: style picker */

    function renderSaverGrid() {
        dom.saverGrid.innerHTML = '';
        var frag = document.createDocumentFragment();
        for (var i = 0; i < SAVER_STYLES.length; i += 1) {
            (function (style) {
                var card = document.createElement('button');
                card.type = 'button';
                card.className = 'saver-card';
                card.setAttribute('role', 'radio');
                card.setAttribute('data-saver', style.id);
                card.innerHTML =
                    '<span class="saver-thumb thumb-' + style.id + '">' + style.thumb +
                    '<span class="saver-check" aria-hidden="true">✓</span></span>' +
                    '<span class="saver-name">' + style.name + '</span>' +
                    '<span class="saver-desc">' + style.desc + '</span>';
                card.addEventListener('click', function () {
                    if (state.prefs.screensaver === style.id) {
                        enterAmbient();
                        return;
                    }
                    state.prefs.screensaver = style.id;
                    AppStore.savePrefs(state.prefs);
                    syncSaverSelection();
                    showToast('Screensaver: ' + style.name + ' — press OK again to preview', 2400);
                });
                frag.appendChild(card);
            }(SAVER_STYLES[i]));
        }
        dom.saverGrid.appendChild(frag);
        syncSaverSelection();
        updateClock();
    }

    function syncSaverSelection() {
        if (!dom.saverGrid) {
            return;
        }
        var current = getSaverStyle(state.prefs.screensaver);
        var cards = dom.saverGrid.querySelectorAll('.saver-card');
        for (var i = 0; i < cards.length; i += 1) {
            var on = cards[i].getAttribute('data-saver') === current.id;
            cards[i].classList.toggle('is-selected', on);
            cards[i].setAttribute('aria-checked', on ? 'true' : 'false');
        }
        if (dom.navSaverSub) {
            dom.navSaverSub.textContent = current.name + ' · ' + formatAmbientLabel(state.prefs.ambientMinutes);
        }
    }

    /* ---------- Stage: hero, marquee wordmark, colour wash ---------- */

    function swapMarquee(word, rgb, direction) {
        var incoming = state.marqueeFlip ? dom.marqueeB : dom.marqueeA;
        var outgoing = state.marqueeFlip ? dom.marqueeA : dom.marqueeB;
        state.marqueeFlip = !state.marqueeFlip;

        incoming.textContent = word;
        incoming.style.color = 'rgba(' + rgb + ', 0.09)';
        incoming.className = 'marquee-word ' + (direction < 0 ? 'in-left' : 'in-right');
        outgoing.className = 'marquee-word ' + (direction < 0 ? 'out-right' : 'out-left');
    }

    function swapWash(rgb, index, total) {
        var incoming = state.washFlip ? dom.washB : dom.washA;
        var outgoing = state.washFlip ? dom.washA : dom.washB;
        state.washFlip = !state.washFlip;

        var ratio = total > 1 ? index / (total - 1) : 0.5;
        var cx = Math.round(18 + ratio * 64);

        incoming.style.backgroundImage =
            'radial-gradient(60% 80% at ' + cx + '% 0%, ' +
            'rgba(' + rgb + ', 0.30) 0%, ' +
            'rgba(' + rgb + ', 0.10) 45%, ' +
            'rgba(10, 12, 16, 0) 78%)';
        incoming.classList.add('is-active');
        outgoing.classList.remove('is-active');
    }

    function updateStage(direction) {
        var visible = state.visibleApps;
        var app = null;
        var key;
        var kicker;
        var title;
        var hint;
        var kickerColor = ACCENT_HEX;

        if (state.focusZone === 'topbar') {
            var item = TOPBAR_ITEMS[state.topbarIndex] || TOPBAR_ITEMS[0];
            key = '__topbar_' + item.id + '__';
            kicker = item.kicker;
            title = item.title;
            hint = item.hint;
        } else if (visible.length === 0) {
            key = '__empty__';
            kicker = 'No pinned apps';
            title = 'Rail empty';
            hint = 'Press Up and open Customize to restore apps';
        } else {
            if (state.focusedIndex >= visible.length) {
                state.focusedIndex = visible.length - 1;
            }
            if (state.focusedIndex < 0) {
                state.focusedIndex = 0;
            }
            app = visible[state.focusedIndex];
            key = app.key + (state.arrangeMode ? '__arrange' : '');
            kicker = state.arrangeMode ? 'Arrange Rail' : (app.category || 'Application');
            title = app.name;
            hint = state.arrangeMode
                ? '◀ ▶ Move tile  ·  ▼ Hide from rail  ·  OK Save order'
                : (app.hint || 'Press OK to open');
            kickerColor = state.arrangeMode ? ACCENT_HEX : (app.accent || kickerColor);
        }

        dom.heroHint.classList.toggle('is-arrange-hint', state.arrangeMode && state.focusZone === 'rail');

        if (key === state.lastHeroKey) {
            return;
        }
        state.lastHeroKey = key;

        dom.heroCategory.textContent = kicker;
        dom.heroCategory.style.color = kickerColor;
        dom.heroTitle.textContent = title;
        dom.heroHint.textContent = hint;

        state.heroFlip = !state.heroFlip;
        dom.heroReadout.className = 'hero-readout ' + (state.heroFlip ? 'anim-a' : 'anim-b');

        if (app) {
            swapMarquee(app.name, app.rgb || ACCENT_RGB, direction);
            swapWash(app.rgb || ACCENT_RGB, state.focusedIndex, visible.length);
        }
    }

    /* ---------- Gliding Focus Frame & Scrollable Rail Viewport ---------- */

    function measureTiles() {
        state.tileRects = [];
        state.viewportWidth = dom.appRail.clientWidth || dom.railViewport.clientWidth || 0;
        for (var i = 0; i < state.tileEls.length; i += 1) {
            var t = state.tileEls[i];
            state.tileRects.push({ x: t.offsetLeft, y: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight });
        }
        if (state.tileRects.length > 0) {
            dom.focusFrame.style.width = state.tileRects[0].w + 'px';
        }
    }

    function updateRailScroll(rect) {
        if (!rect || state.visibleApps.length <= 6 || state.viewportWidth <= 0) {
            if (state.railScrollX !== 0) {
                state.railScrollX = 0;
                dom.railTrack.style.transform = 'translate3d(0, 0, 0)';
            }
            return;
        }

        var lastRect = state.tileRects[state.tileRects.length - 1];
        var totalTrackWidth = lastRect ? (lastRect.x + lastRect.w) : state.viewportWidth;
        var maxScroll = Math.max(0, totalTrackWidth - state.viewportWidth);
        var margin = Math.round(rect.w * 0.45);
        var nextScroll = state.railScrollX;

        if (rect.x - nextScroll < margin) {
            nextScroll = rect.x - margin;
        } else if ((rect.x + rect.w) - nextScroll > state.viewportWidth - margin) {
            nextScroll = (rect.x + rect.w) - (state.viewportWidth - margin);
        }

        if (nextScroll < 0) { nextScroll = 0; }
        if (nextScroll > maxScroll) { nextScroll = maxScroll; }

        if (nextScroll !== state.railScrollX) {
            state.railScrollX = nextScroll;
            dom.railTrack.style.transform = 'translate3d(' + (-Math.round(nextScroll)) + 'px, 0, 0)';
        }
    }

    function positionFrame() {
        var rect = state.tileRects[state.focusedIndex];
        dom.focusFrame.classList.toggle('is-arranging', state.arrangeMode);

        if (state.focusZone !== 'rail' || !rect) {
            dom.focusFrame.classList.remove('is-visible');
            return;
        }
        updateRailScroll(rect);
        dom.focusFrame.style.transform =
            'translate3d(' + rect.x + 'px, ' + (rect.y - TILE_LIFT_PX) + 'px, 0) scale(' + TILE_SCALE + ')';
        dom.focusFrame.classList.add('is-visible');
    }

    /* ---------- Inline On-Rail Arrange Mode ---------- */

    function setArrangeMode(enabled, silent) {
        if (state.arrangeMode === enabled) {
            return;
        }
        // If switching into manual arrange while sorted by Recent First, adopt current visual order as custom order
        if (enabled && state.prefs.sortOrder === 'recent') {
            var ordered = state.visibleApps.slice();
            for (var i = 0; i < state.apps.length; i += 1) {
                if (state.apps[i].visible === false) {
                    ordered.push(state.apps[i]);
                }
            }
            state.apps = ordered;
            state.prefs.sortOrder = 'custom';
            AppStore.savePrefs(state.prefs);
            AppStore.saveApps(state.apps);
            syncPreferenceButtons();
        }

        state.arrangeMode = !!enabled;
        state.lastHeroKey = '';
        positionFrame();
        updateStage(0);

        if (!silent) {
            showToast(
                state.arrangeMode
                    ? 'Arrange Mode — use ◀ ▶ to move tile, ▼ to hide, OK when done.'
                    : 'Saved app rail order.',
                2200
            );
        }
    }

    function swapFocusedTileOnRail(delta) {
        var visible = state.visibleApps;
        if (visible.length < 2) {
            return;
        }
        var targetVisIdx = state.focusedIndex + delta;
        if (targetVisIdx < 0 || targetVisIdx >= visible.length) {
            return;
        }
        var currentApp = visible[state.focusedIndex];
        var neighborApp = visible[targetVisIdx];
        var idxA = state.apps.indexOf(currentApp);
        var idxB = state.apps.indexOf(neighborApp);
        if (idxA === -1 || idxB === -1) {
            return;
        }

        state.apps[idxA] = neighborApp;
        state.apps[idxB] = currentApp;
        AppStore.saveApps(state.apps);

        state.focusedIndex = targetVisIdx;
        dom.railTrack.classList.add('no-track-anim');
        renderRail();
        setTimeout(function () {
            dom.railTrack.classList.remove('no-track-anim');
        }, 30);
    }

    function hideFocusedTileFromArrange() {
        var visible = state.visibleApps;
        if (visible.length <= 1) {
            showToast('Keep at least one app on your rail.', 2000);
            return;
        }
        var targetApp = visible[state.focusedIndex];
        if (!targetApp) {
            return;
        }
        targetApp.visible = false;
        AppStore.saveApps(state.apps);
        if (state.focusedIndex >= visible.length - 1) {
            state.focusedIndex = Math.max(0, visible.length - 2);
        }
        state.lastHeroKey = '';
        renderRail();
        showToast('Hidden ' + targetApp.name + ' — restore anytime in Customize.', 2400);
    }

    /* ---------- Rail Rendering ---------- */

    function renderRail() {
        var visible = computeVisibleApps();
        var playIntro = !state.hasPlayedIntro;

        dom.appRail.innerHTML = '';
        dom.appRail.classList.toggle('is-scrollable', visible.length > 6);
        state.tileEls = [];
        state.tileRects = [];
        state.prevFocusedIndex = -1;

        if (visible.length === 0) {
            var empty = document.createElement('div');
            empty.className = 'empty-rail';
            empty.textContent = 'All apps are hidden. Press Up and select Customize to enable the apps you want.';
            dom.appRail.appendChild(empty);
            state.focusZone = 'topbar';
            state.topbarIndex = 3;
            applyMainFocus(0);
            if (playIntro) {
                state.hasPlayedIntro = true;
                dom.launcher.classList.remove('is-intro');
            }
            return;
        }

        if (state.focusedIndex >= visible.length) {
            state.focusedIndex = visible.length - 1;
        }

        var frag = document.createDocumentFragment();

        for (var i = 0; i < visible.length; i += 1) {
            (function (app, idx) {
                var icon = AppStore.getIconSvg(app.iconKey);

                var tile = document.createElement('button');
                tile.type = 'button';
                tile.className = 'app-tile';
                tile.setAttribute('role', 'option');
                tile.setAttribute('tabindex', '-1');
                tile.style.setProperty('--tile-accent', app.accent || ACCENT_HEX);
                tile.style.setProperty('--tile-rgb', app.rgb || ACCENT_RGB);
                if (playIntro) {
                    tile.style.setProperty('--d', (120 + idx * 55) + 'ms');
                }

                var aura = document.createElement('div');
                aura.className = 'app-tile-aura';
                aura.setAttribute('aria-hidden', 'true');

                var head = document.createElement('div');
                head.className = 'app-tile-head';

                var numEl = document.createElement('span');
                numEl.className = 'app-tile-num';
                numEl.textContent = idx < 9 ? String(idx + 1) : '';
                if (idx >= 9) {
                    numEl.classList.add('is-empty');
                }

                var catEl = document.createElement('span');
                catEl.className = 'app-tile-cat';
                catEl.textContent = app.category || 'App';

                head.appendChild(numEl);
                head.appendChild(catEl);

                var emblemWrap = document.createElement('div');
                emblemWrap.className = 'app-tile-emblem';

                var halo = document.createElement('span');
                halo.className = 'app-tile-halo';
                halo.setAttribute('aria-hidden', 'true');

                var mark = document.createElement('div');
                mark.className = 'app-tile-mark';
                mark.innerHTML = icon;

                emblemWrap.appendChild(halo);
                emblemWrap.appendChild(mark);

                var foot = document.createElement('div');
                foot.className = 'app-tile-foot';

                var nameEl = document.createElement('div');
                nameEl.className = 'app-tile-name';
                nameEl.textContent = app.name;

                var barEl = document.createElement('span');
                barEl.className = 'app-tile-bar';
                barEl.setAttribute('aria-hidden', 'true');

                foot.appendChild(nameEl);
                foot.appendChild(barEl);

                tile.appendChild(aura);
                tile.appendChild(head);
                tile.appendChild(emblemWrap);
                tile.appendChild(foot);

                tile.addEventListener('mouseenter', function () {
                    noteUserActivity();
                    if (state.activeModal || state.ambientActive || (state.focusZone === 'rail' && state.focusedIndex === idx)) {
                        return;
                    }
                    var dir = idx > state.focusedIndex ? 1 : -1;
                    state.focusZone = 'rail';
                    state.focusedIndex = idx;
                    applyMainFocus(dir);
                });

                tile.addEventListener('click', function () {
                    noteUserActivity();
                    if (state.launching || dom.curtain.classList.contains('is-active')) {
                        return;
                    }
                    if (state.arrangeMode) {
                        setArrangeMode(false, false);
                        return;
                    }
                    state.focusZone = 'rail';
                    state.focusedIndex = idx;
                    applyMainFocus(0);
                    launchFocusedApp();
                });

                state.tileEls.push(tile);
                frag.appendChild(tile);
            }(visible[i], i));
        }

        dom.appRail.appendChild(frag);

        measureTiles();
        applyMainFocus(0);

        requestAnimationFrame(function () {
            measureTiles();
            positionFrame();
        });

        if (playIntro) {
            state.hasPlayedIntro = true;
            setTimeout(function () {
                dom.launcher.classList.remove('is-intro');
            }, 120 + visible.length * 55 + 480);
        }

        setTimeout(function () {
            dom.focusFrame.classList.remove('no-anim');
        }, 60);
    }

    function applyMainFocus(direction) {
        if (state.prevFocusedIndex >= 0 && state.tileEls[state.prevFocusedIndex]) {
            state.tileEls[state.prevFocusedIndex].classList.remove('is-focused');
        }

        for (var i = 0; i < state.topbarButtons.length; i += 1) {
            if (state.focusZone === 'topbar' && i === state.topbarIndex) {
                state.topbarButtons[i].classList.add('is-focused');
            } else {
                state.topbarButtons[i].classList.remove('is-focused');
            }
        }

        if (state.focusZone === 'rail' && state.tileEls[state.focusedIndex]) {
            state.tileEls[state.focusedIndex].classList.add('is-focused');
            state.prevFocusedIndex = state.focusedIndex;
        } else {
            state.prevFocusedIndex = -1;
        }

        positionFrame();
        updateStage(direction || 0);
    }

    function triggerTopbarAction(index) {
        if (index === 0) {
            openInputsModal();
        } else if (index === 1) {
            enterAmbient();
        } else if (index === 2) {
            AppStore.openTvSettings(
                function () {},
                function (msg) {
                    showToast(msg, 2800);
                }
            );
        } else {
            openCustomizeModal();
        }
    }

    /* ---------- Launch Curtain ---------- */

    function showCurtain(app) {
        if (state.curtainTimer) {
            clearTimeout(state.curtainTimer);
        }
        var parts = String(app.rgb || ACCENT_RGB).split(',');
        var dark = [];
        for (var i = 0; i < 3; i += 1) {
            dark.push(Math.round((parseInt(parts[i], 10) || 0) * 0.16 + 6));
        }
        dom.curtain.style.backgroundColor = 'rgb(' + dark.join(',') + ')';
        dom.curtain.style.setProperty('--curtain-accent', app.accent || ACCENT_HEX);
        dom.curtain.style.setProperty('--curtain-rgb', app.rgb || ACCENT_RGB);
        dom.curtainMark.innerHTML = AppStore.getIconSvg(app.iconKey);
        dom.curtainMark.style.color = app.accent || ACCENT_HEX;
        dom.curtainLabel.textContent = app.name;
        dom.curtain.classList.add('is-active');
    }

    function hideCurtain() {
        if (state.launchTimer) {
            clearTimeout(state.launchTimer);
            state.launchTimer = null;
        }
        if (state.curtainTimer) {
            clearTimeout(state.curtainTimer);
            state.curtainTimer = null;
        }
        state.launching = false;
        if (dom.curtain && dom.curtain.classList.contains('is-active')) {
            dom.curtain.classList.remove('is-active');
            void dom.curtain.offsetHeight;
        }
    }

    function launchFocusedApp() {
        var app = state.visibleApps[state.focusedIndex];
        if (!app || state.launching) {
            return;
        }

        if (state.arrangeMode) {
            setArrangeMode(false, false);
            return;
        }

        state.launching = true;
        state.launchStartedAt = Date.now();
        showCurtain(app);
        // Keep the curtain visible until Tizen actually hides Quiet Cinema behind the new app
        // (`visibilitychange` -> document.hidden). This 5s timer is only a safety net if a launch stalls.
        state.curtainTimer = setTimeout(hideCurtain, 5000);

        // Wait for the curtain to actually paint and settle on screen before invoking Tizen launch,
        // otherwise fast / already-warm apps swap windows before frame 1 of the curtain is drawn.
        requestAnimationFrame(function () {
            if (!state.launching) {
                return;
            }
            state.launchTimer = setTimeout(function () {
                state.launchTimer = null;
                if (!state.launching) {
                    return;
                }
                AppStore.launchTizenApp(app, {
                    onSuccess: function () {
                        app.lastOpenedAt = Date.now();
                        AppStore.saveApps(state.apps);
                        if (state.curtainTimer) {
                            clearTimeout(state.curtainTimer);
                        }
                        state.curtainTimer = setTimeout(hideCurtain, 4500);
                    },
                    onPreview: function () {
                        app.lastOpenedAt = Date.now();
                        AppStore.saveApps(state.apps);
                        if (state.curtainTimer) {
                            clearTimeout(state.curtainTimer);
                        }
                        state.curtainTimer = setTimeout(hideCurtain, 950);
                    },
                    onError: function (reason) {
                        hideCurtain();
                        showToast('Could not open ' + app.name + ': ' + reason, 4600);
                    }
                });
            }, 160);
        });
    }

    /* ---------- Shared 2D Spatial Modal Navigation ---------- */

    function getActiveModalRoot() {
        if (state.activeModal === 'inputs') {
            return dom.inputsModal;
        }
        if (state.activeModal === 'customize') {
            return dom.modal;
        }
        return null;
    }

    var SCROLL_BOX_SELECTOR = '.manage-list, .scan-results, .inputs-grid, .pref-list, .saver-scroll, .remote-shortcuts';

    function getModalFocusables(referenceEl) {
        var root = getActiveModalRoot();
        if (!root) {
            return [];
        }
        // Items scrolled out of view stay reachable when they share a scroll box with the reference element
        var refBox = referenceEl && referenceEl.closest ? referenceEl.closest(SCROLL_BOX_SELECTOR) : null;
        var nodes = root.querySelectorAll('button, input');
        var list = [];
        for (var i = 0; i < nodes.length; i += 1) {
            var el = nodes[i];
            if (el.offsetParent === null) {
                continue;
            }
            var scrollBox = el.closest ? el.closest(SCROLL_BOX_SELECTOR) : null;
            if (scrollBox && scrollBox !== refBox) {
                var boxRect = scrollBox.getBoundingClientRect();
                var elRect = el.getBoundingClientRect();
                if (elRect.bottom < boxRect.top + 2 || elRect.top > boxRect.bottom - 2) {
                    continue;
                }
            }
            list.push(el);
        }
        return list;
    }

    function setModalFocusEl(targetEl) {
        var items = getModalFocusables(targetEl);
        if (items.length === 0) {
            state.modalFocusedEl = null;
            return;
        }

        var chosen = targetEl;
        if (!chosen || items.indexOf(chosen) === -1) {
            chosen = items[0];
        }

        if (state.modalFocusedEl && state.modalFocusedEl !== chosen) {
            state.modalFocusedEl.classList.remove('is-focused');
        }
        chosen.classList.add('is-focused');
        state.modalFocusedEl = chosen;

        if (state.activeModal === 'customize') {
            var navSection = chosen.getAttribute('data-section');
            if (navSection) {
                // TV-style: moving through the sidebar previews each section immediately
                if (navSection !== state.customizeSection) {
                    showCustomizeSection(navSection);
                }
            } else if (chosen.closest && chosen.closest('.settings-section')) {
                state.sectionFocus[state.customizeSection] = chosen;
                var hl = chosen.getAttribute('data-hl');
                if (hl && dom.remoteDiagram) {
                    dom.remoteDiagram.setAttribute('data-hl', hl);
                }
            }
        }

        if (typeof chosen.scrollIntoView === 'function') {
            chosen.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    }

    function findSpatialNext(currentEl, direction) {
        var items = getModalFocusables(currentEl);
        if (items.length === 0) {
            return null;
        }
        if (!currentEl || items.indexOf(currentEl) === -1) {
            return items[0];
        }

        var r1 = currentEl.getBoundingClientRect();
        var cx1 = r1.left + r1.width / 2;
        var cy1 = r1.top + r1.height / 2;

        var bestEl = null;
        var bestScore = Infinity;

        for (var i = 0; i < items.length; i += 1) {
            var candidate = items[i];
            if (candidate === currentEl) {
                continue;
            }

            var r2 = candidate.getBoundingClientRect();
            var cx2 = r2.left + r2.width / 2;
            var cy2 = r2.top + r2.height / 2;

            var primaryGap = 0;
            var crossGap = 0;
            var alignedCenterDiff = 0;
            var overlap;

            if (direction === 'left') {
                if (r2.right > r1.left + 8 || cx2 >= cx1 - 4) {
                    continue;
                }
                primaryGap = Math.max(0, r1.left - r2.right);
                overlap = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
                crossGap = overlap > 0 ? 0 : Math.min(Math.abs(r2.top - r1.bottom), Math.abs(r1.top - r2.bottom));
                alignedCenterDiff = Math.abs(cy2 - cy1);
            } else if (direction === 'right') {
                if (r2.left < r1.right - 8 || cx2 <= cx1 + 4) {
                    continue;
                }
                primaryGap = Math.max(0, r2.left - r1.right);
                overlap = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
                crossGap = overlap > 0 ? 0 : Math.min(Math.abs(r2.top - r1.bottom), Math.abs(r1.top - r2.bottom));
                alignedCenterDiff = Math.abs(cy2 - cy1);
            } else if (direction === 'up') {
                if (r2.bottom > r1.top + 8 || cy2 >= cy1 - 4) {
                    continue;
                }
                primaryGap = Math.max(0, r1.top - r2.bottom);
                overlap = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
                crossGap = overlap > 0 ? 0 : Math.min(Math.abs(r2.left - r1.right), Math.abs(r1.left - r2.right));
                alignedCenterDiff = Math.abs(cx2 - cx1);
            } else if (direction === 'down') {
                if (r2.top < r1.bottom - 8 || cy2 <= cy1 + 4) {
                    continue;
                }
                primaryGap = Math.max(0, r2.top - r1.bottom);
                overlap = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
                crossGap = overlap > 0 ? 0 : Math.min(Math.abs(r2.left - r1.right), Math.abs(r1.left - r2.right));
                alignedCenterDiff = Math.abs(cx2 - cx1);
            }

            var score = primaryGap + (crossGap * 4.5) + (alignedCenterDiff * 0.25);
            if (score < bestScore) {
                bestScore = score;
                bestEl = candidate;
            }
        }

        return bestEl;
    }

    function closeActiveModal() {
        var wasCustomize = state.activeModal === 'customize';
        if (state.modalFocusedEl) {
            state.modalFocusedEl.classList.remove('is-focused');
        }
        state.modalFocusedEl = null;
        state.activeModal = null;

        dom.modal.classList.add('is-hidden');
        dom.inputsModal.classList.add('is-hidden');

        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        state.lastHeroKey = '';
        if (wasCustomize) {
            renderRail();
        } else {
            applyMainFocus(0);
        }
    }

    /* ---------- Inputs & HDMI Switcher Modal ---------- */

    function isSourcePinned(sourceSpec) {
        for (var i = 0; i < state.apps.length; i += 1) {
            if (state.apps[i].sourceSpec === sourceSpec && state.apps[i].visible !== false) {
                return true;
            }
        }
        return false;
    }

    function togglePinInputToRail(inputObj) {
        var i;
        for (i = 0; i < state.apps.length; i += 1) {
            if (state.apps[i].sourceSpec === inputObj.sourceSpec) {
                state.apps[i].visible = state.apps[i].visible === false;
                state.apps[i].name = inputObj.name;
                state.apps[i].iconKey = inputObj.iconKey;
                AppStore.saveApps(state.apps);
                renderInputsList(inputObj.sourceSpec, 'pin');
                renderRail();
                showToast((state.apps[i].visible ? 'Pinned ' : 'Unpinned ') + inputObj.name, 2000);
                return;
            }
        }

        state.apps.push({
            key: 'input_' + inputObj.type.toLowerCase() + '_' + inputObj.number,
            name: inputObj.name,
            category: inputObj.portLabel,
            hint: 'Switch TV video source to ' + inputObj.portLabel,
            accent: '#7CC6FE',
            rgb: '124, 198, 254',
            iconKey: inputObj.iconKey || 'hdmi',
            sourceSpec: inputObj.sourceSpec,
            candidateIds: [],
            matchNames: [],
            lastOpenedAt: 0,
            visible: true
        });
        AppStore.saveApps(state.apps);
        renderInputsList(inputObj.sourceSpec, 'pin');
        renderRail();
        showToast('Pinned ' + inputObj.name + ' to your rail.', 2200);
    }

    function renderInputsList(focusSpec, focusAction) {
        dom.inputsList.innerHTML = '';
        var frag = document.createDocumentFragment();

        for (var i = 0; i < state.detectedInputs.length; i += 1) {
            (function (inp) {
                var tile = document.createElement('div');
                tile.className = 'source-tile' + (inp.connected ? ' is-live' : '');

                var switchBtn = document.createElement('button');
                switchBtn.type = 'button';
                switchBtn.className = 'source-card';
                switchBtn.setAttribute('data-source-spec', inp.sourceSpec);
                switchBtn.setAttribute('data-source-action', 'switch');
                switchBtn.setAttribute('aria-label', 'Switch to ' + inp.name);

                var mark = document.createElement('span');
                mark.className = 'source-mark';
                mark.innerHTML = AppStore.getIconSvg(inp.iconKey || 'hdmi');

                var status = document.createElement('span');
                status.className = 'source-status';
                var dot = document.createElement('span');
                dot.className = 'signal-dot' + (inp.connected ? ' is-live' : '');
                var statusText = document.createElement('span');
                if (inp.type === 'TV') {
                    statusText.textContent = 'Tuner';
                } else {
                    statusText.textContent = inp.connected ? 'Signal' : 'No signal';
                }
                status.appendChild(dot);
                status.appendChild(statusText);

                var top = document.createElement('span');
                top.className = 'source-top';
                top.appendChild(mark);
                top.appendChild(status);

                var nameEl = document.createElement('span');
                nameEl.className = 'source-name';
                nameEl.textContent = inp.name;

                var portEl = document.createElement('span');
                portEl.className = 'source-port';
                portEl.textContent = inp.type === 'TV'
                    ? 'Broadcast'
                    : (inp.name !== inp.portLabel ? inp.portLabel : 'HDMI input');

                switchBtn.appendChild(top);
                switchBtn.appendChild(nameEl);
                switchBtn.appendChild(portEl);
                switchBtn.addEventListener('click', function () {
                    closeActiveModal();
                    AppStore.switchToSource(inp.sourceSpec, {
                        onSuccess: function () {},
                        onPreview: function () {
                            showToast('Preview: would switch TV to ' + inp.name, 2200);
                        },
                        onError: function (msg) {
                            showToast(msg, 3400);
                        }
                    });
                });

                var pinned = isSourcePinned(inp.sourceSpec);
                var pinBtn = document.createElement('button');
                pinBtn.type = 'button';
                pinBtn.className = 'source-pin' + (pinned ? ' is-active' : '');
                pinBtn.innerHTML =
                    '<span class="pin-glyph" aria-hidden="true">' + (pinned ? '✓' : '+') + '</span>' +
                    '<span>' + (pinned ? 'On Home Rail' : 'Pin to Home') + '</span>';
                pinBtn.setAttribute('data-source-spec', inp.sourceSpec);
                pinBtn.setAttribute('data-source-action', 'pin');
                pinBtn.addEventListener('click', function () {
                    togglePinInputToRail(inp);
                });

                tile.appendChild(switchBtn);
                tile.appendChild(pinBtn);
                frag.appendChild(tile);
            }(state.detectedInputs[i]));
        }

        dom.inputsList.appendChild(frag);

        var targetBtn = null;
        if (focusSpec) {
            targetBtn = dom.inputsList.querySelector(
                'button[data-source-spec="' + focusSpec + '"][data-source-action="' + (focusAction || 'switch') + '"]'
            );
        }
        if (!targetBtn) {
            for (var j = 0; j < state.detectedInputs.length; j += 1) {
                if (state.detectedInputs[j].type === 'HDMI' && state.detectedInputs[j].connected) {
                    targetBtn = dom.inputsList.querySelector(
                        'button[data-source-spec="' + state.detectedInputs[j].sourceSpec + '"][data-source-action="switch"]'
                    );
                    break;
                }
            }
        }
        if (!targetBtn) {
            targetBtn = dom.inputsList.querySelector('button[data-source-action="switch"]') || dom.closeInputsBtn;
        }
        if (state.modalFocusedEl) {
            state.modalFocusedEl.classList.remove('is-focused');
        }
        state.modalFocusedEl = null;
        setModalFocusEl(targetBtn);
    }

    function openInputsModal() {
        if (state.arrangeMode) {
            setArrangeMode(false, true);
        }
        state.activeModal = 'inputs';
        dom.inputsList.innerHTML = '';
        dom.inputsModal.classList.remove('is-hidden');
        state.modalFocusedEl = null;
        setModalFocusEl(dom.closeInputsBtn);

        AppStore.getTvInputs(function (inputs) {
            state.detectedInputs = inputs;
            if (state.activeModal === 'inputs') {
                renderInputsList();
            }
        });
    }

    /* ---------- Customize Modal ---------- */

    function loadAboutTvBanner() {
        if (state.aboutTvText) {
            dom.aboutTvReadout.textContent = state.aboutTvText;
            return;
        }
        AppStore.getAboutTvInfo(function (info) {
            var parts = [];
            if (info.model) { parts.push(info.model); }
            if (info.system) { parts.push(info.system); }
            if (info.ip) { parts.push(info.ip); }
            parts.push('Quiet Cinema v' + (info.version || '2.0.0'));
            state.aboutTvText = parts.join(' · ');
            dom.aboutTvReadout.textContent = state.aboutTvText;
        });
    }

    function showCustomizeSection(name) {
        state.customizeSection = name;
        var i;
        for (i = 0; i < dom.navItems.length; i += 1) {
            dom.navItems[i].classList.toggle('is-current', dom.navItems[i].getAttribute('data-section') === name);
        }
        for (i = 0; i < dom.sectionPanels.length; i += 1) {
            dom.sectionPanels[i].classList.toggle('is-active', dom.sectionPanels[i].getAttribute('data-panel') === name);
        }
    }

    function getNavItem(name) {
        return dom.modal.querySelector('.nav-item[data-section="' + name + '"]');
    }

    // Where focus lands when moving right from the sidebar into a section
    function getSectionEntry(name) {
        var remembered = state.sectionFocus[name];
        if (remembered && document.body.contains(remembered) && remembered.offsetParent !== null) {
            return remembered;
        }
        var panel = dom.modal.querySelector('.settings-section[data-panel="' + name + '"]');
        if (!panel) {
            return null;
        }
        var preferred = {
            rail: '.manage-list button',
            prefs: '.pref-row',
            saver: '.saver-card.is-selected',
            add: '#custom-name-input',
            remote: '.shortcut-row'
        }[name];
        return (preferred && panel.querySelector(preferred)) || panel.querySelector('button, input');
    }

    function openCustomizeModal() {
        if (state.arrangeMode) {
            setArrangeMode(false, true);
        }
        state.activeModal = 'customize';
        state.sectionFocus = {};
        dom.modal.classList.remove('is-hidden');
        showCustomizeSection('rail');
        syncPreferenceButtons();
        renderManageList();
        renderSaverGrid();
        renderScanResults();
        loadAboutTvBanner();

        state.modalFocusedEl = null;
        setModalFocusEl(getNavItem('rail') || dom.closeModalBtn);
    }

    function restoreRowFocus(appKey, action) {
        var btn = dom.manageList.querySelector('button[data-app-key="' + appKey + '"][data-action="' + action + '"]');
        if (btn) {
            state.modalFocusedEl = null;
            setModalFocusEl(btn);
        }
    }

    function makeRowButton(label, appKey, action, isActive) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'row-btn' + (isActive ? ' is-active' : '');
        btn.textContent = label;
        btn.setAttribute('data-app-key', appKey);
        btn.setAttribute('data-action', action);
        return btn;
    }

    function makeIconButton(glyph, appKey, action, isDisabled) {
        var btn = makeRowButton(glyph, appKey, action, false);
        btn.className = 'icon-btn' + (isDisabled ? ' is-disabled' : '');
        return btn;
    }

    function moveApp(idx, delta, appKey, action, btn) {
        var target = idx + delta;
        if (target < 0 || target >= state.apps.length) {
            setModalFocusEl(btn);
            return;
        }
        var temp = state.apps[target];
        state.apps[target] = state.apps[idx];
        state.apps[idx] = temp;
        AppStore.saveApps(state.apps);
        renderManageList();
        restoreRowFocus(appKey, action);
    }

    function renderManageList() {
        dom.manageList.innerHTML = '';
        var frag = document.createDocumentFragment();
        var shownCount = 0;
        var lastIdx = state.apps.length - 1;

        for (var i = 0; i < state.apps.length; i += 1) {
            (function (app, idx) {
                var shown = app.visible !== false;
                if (shown) {
                    shownCount += 1;
                }

                var row = document.createElement('div');
                row.className = 'manage-row' + (shown ? '' : ' is-hidden-app');
                row.style.setProperty('--row-accent', app.accent || ACCENT_HEX);
                row.style.setProperty('--row-rgb', app.rgb || ACCENT_RGB);

                var indexEl = document.createElement('div');
                indexEl.className = 'manage-index';
                indexEl.textContent = String(idx + 1);

                var mark = document.createElement('div');
                mark.className = 'manage-mark';
                mark.innerHTML = AppStore.getIconSvg(app.iconKey || 'generic');

                var info = document.createElement('div');
                info.className = 'manage-info';

                var nameEl = document.createElement('div');
                nameEl.className = 'manage-name';
                nameEl.textContent = app.name;

                var idEl = document.createElement('div');
                idEl.className = 'manage-id';
                idEl.textContent = app.sourceSpec
                    ? (app.category || 'TV Input')
                    : (AppStore.getPrimaryAppId(app) || 'No App ID');

                info.appendChild(nameEl);
                info.appendChild(idEl);

                var toggleBtn = makeRowButton('', app.key, 'toggle', shown);
                toggleBtn.className = 'switch-btn' + (shown ? ' is-on' : '');
                toggleBtn.setAttribute('aria-label', (shown ? 'Hide ' : 'Show ') + app.name);
                toggleBtn.innerHTML =
                    '<span class="switch-label">' + (shown ? 'Shown' : 'Hidden') + '</span>' +
                    '<span class="switch" aria-hidden="true"><span class="switch-knob"></span></span>';
                toggleBtn.addEventListener('click', function () {
                    app.visible = app.visible === false;
                    AppStore.saveApps(state.apps);
                    renderManageList();
                    restoreRowFocus(app.key, 'toggle');
                });

                var upBtn = makeIconButton('▲', app.key, 'up', idx === 0);
                upBtn.setAttribute('aria-label', 'Move ' + app.name + ' earlier');
                upBtn.addEventListener('click', function () {
                    moveApp(idx, -1, app.key, 'up', upBtn);
                });

                var downBtn = makeIconButton('▼', app.key, 'down', idx === lastIdx);
                downBtn.setAttribute('aria-label', 'Move ' + app.name + ' later');
                downBtn.addEventListener('click', function () {
                    moveApp(idx, 1, app.key, 'down', downBtn);
                });

                row.appendChild(indexEl);
                row.appendChild(mark);
                row.appendChild(info);
                row.appendChild(toggleBtn);
                row.appendChild(upBtn);
                row.appendChild(downBtn);
                frag.appendChild(row);
            }(state.apps[i], i));
        }

        dom.manageList.appendChild(frag);
        if (dom.navRailCount) {
            dom.navRailCount.textContent = shownCount + ' of ' + state.apps.length + ' shown';
        }
    }

    function renderScanResults() {
        var hasResults = state.scannedApps && state.scannedApps.length > 0;
        var hasScanned = !!(state.scanMeta && state.scanMeta.scanned);
        var bloatCount = (state.scanMeta && state.scanMeta.bloatFiltered) || 0;

        dom.toggleBloatBtn.classList.toggle('is-hidden', !(bloatCount > 0 || state.showBloatInScan));
        dom.scanEmpty.classList.toggle('is-hidden', hasResults);
        if (!hasResults) {
            dom.scanEmpty.innerHTML = hasScanned
                ? '<span>No new apps found on this TV.</span>'
                : '<span>Select <strong>Scan TV Apps</strong> to list the apps installed on this TV.</span>';
        }

        if (state.showBloatInScan) {
            dom.scanHeadingText.textContent = 'Detected on TV · All';
            dom.toggleBloatBtn.textContent = 'Hide Bloatware';
        } else if (hasScanned) {
            dom.scanHeadingText.textContent = 'Detected on TV' + (bloatCount > 0 ? ' · ' + bloatCount + ' bloat hidden' : '');
            dom.toggleBloatBtn.textContent = 'Show Bloatware';
        } else {
            dom.scanHeadingText.textContent = 'Detected on TV';
        }

        dom.scanResults.innerHTML = '';
        if (!hasResults) {
            return;
        }
        var frag = document.createDocumentFragment();

        for (var i = 0; i < state.scannedApps.length; i += 1) {
            (function (found) {
                var item = document.createElement('div');
                item.className = 'scan-item' + (found.isBloat ? ' is-bloat-item' : '');

                var info = document.createElement('div');
                info.className = 'manage-info';

                var nameEl = document.createElement('div');
                nameEl.className = 'manage-name';
                nameEl.textContent = found.name;
                if (found.isBloat) {
                    var badge = document.createElement('span');
                    badge.className = 'bloat-badge';
                    badge.textContent = 'Bloat';
                    nameEl.appendChild(badge);
                }

                var idEl = document.createElement('div');
                idEl.className = 'manage-id';
                idEl.textContent = found.id;

                info.appendChild(nameEl);
                info.appendChild(idEl);

                var actions = document.createElement('div');
                actions.className = 'scan-actions';

                var addBtn = document.createElement('button');
                addBtn.type = 'button';
                addBtn.className = 'row-btn';
                addBtn.textContent = 'Add';
                addBtn.addEventListener('click', function () {
                    addOrUpdateApp(found.name, found.id, found.hubId);
                });

                var blockBtn = document.createElement('button');
                blockBtn.type = 'button';
                blockBtn.className = 'row-btn';
                blockBtn.textContent = found.isBloat ? 'Unhide' : 'Block';
                blockBtn.addEventListener('click', function () {
                    AppStore.setAppBlocked(found.id, !found.isBloat);
                    runTvAppScan(true);
                });

                actions.appendChild(addBtn);
                actions.appendChild(blockBtn);

                item.appendChild(info);
                item.appendChild(actions);
                frag.appendChild(item);
            }(state.scannedApps[i]));
        }

        dom.scanResults.appendChild(frag);
    }

    function addOrUpdateApp(name, appId, hubId) {
        var cleanName = (name || '').trim();
        var cleanId = (appId || '').trim();

        if (!cleanName || !cleanId) {
            showToast('Enter both an App Name and a Tizen App ID.', 2600);
            return;
        }

        for (var i = 0; i < state.apps.length; i += 1) {
            if (state.apps[i].sourceSpec) {
                continue;
            }
            if (state.apps[i].name.toLowerCase() === cleanName.toLowerCase()) {
                if (!Array.isArray(state.apps[i].candidateIds)) {
                    state.apps[i].candidateIds = [];
                }
                if (state.apps[i].candidateIds.indexOf(cleanId) === -1) {
                    state.apps[i].candidateIds.unshift(cleanId);
                }
                if (hubId && !state.apps[i].hubId) {
                    state.apps[i].hubId = hubId;
                }
                state.apps[i].visible = true;
                AppStore.rememberWorkingId(state.apps[i].key, cleanId);
                AppStore.saveApps(state.apps);
                dom.customNameInput.value = '';
                dom.customIdInput.value = '';
                renderManageList();
                showToast('Updated ' + cleanName, 2200);
                return;
            }
        }

        var preset = AppStore.getBrandPreset(cleanName + ' ' + cleanId);
        state.customSeq += 1;
        var key = 'custom_' + Date.now() + '_' + state.customSeq;
        state.apps.push({
            key: key,
            name: cleanName,
            category: preset ? preset.category : 'Pinned',
            hint: preset ? preset.hint : ('Press OK to open ' + cleanName),
            accent: preset ? preset.accent : ACCENT_HEX,
            rgb: preset ? preset.rgb : ACCENT_RGB,
            iconKey: preset ? preset.iconKey : 'generic',
            hubId: hubId || (preset ? preset.hubId : ''),
            candidateIds: [cleanId],
            matchNames: [cleanName.toLowerCase()],
            lastOpenedAt: 0,
            visible: true
        });
        AppStore.rememberWorkingId(key, cleanId);
        AppStore.saveApps(state.apps);
        dom.customNameInput.value = '';
        dom.customIdInput.value = '';
        renderManageList();
        showToast('Added ' + cleanName, 2200);
    }

    function runTvAppScan(silent) {
        AppStore.scanInstalledApps(
            function (results, meta) {
                state.scannedApps = results;
                state.scanMeta = meta || { systemFiltered: 0, bloatFiltered: 0 };
                state.scanMeta.scanned = true;
                renderScanResults();
                if (!silent) {
                    showToast(
                        'Found ' + results.length + ' clean apps (' +
                        state.scanMeta.bloatFiltered + ' bloatware & ' +
                        state.scanMeta.systemFiltered + ' system daemons hidden).',
                        3400
                    );
                }
                if (state.activeModal === 'customize' && !silent) {
                    setModalFocusEl(dom.scanAppsBtn);
                }
            },
            function (errorMessage) {
                showToast(errorMessage, 3800);
            },
            { includeBloat: state.showBloatInScan }
        );
    }

    /* ---------- Input Handling ---------- */

    function handleBackAction() {
        var now = Date.now();
        if (now - state.lastBackHandledAt < 250) {
            return;
        }
        state.lastBackHandledAt = now;
        noteUserActivity();
        if (exitAmbient()) {
            return;
        }
        if (dom.curtain.classList.contains('is-active')) {
            hideCurtain();
            return;
        }
        if (state.activeModal) {
            closeActiveModal();
            return;
        }
        if (state.arrangeMode) {
            setArrangeMode(false, false);
            return;
        }
        if (state.focusZone === 'topbar') {
            state.focusZone = 'rail';
            applyMainFocus(0);
            return;
        }
        if (AppStore.isTizenRuntime()) {
            AppStore.hideLauncher();
        } else {
            showToast('Back pressed — hides launcher warm in RAM on TV.', 2000);
        }
    }

    function handleModalKeydown(e) {
        noteUserActivity();
        var code = e.keyCode;
        var activeEl = document.activeElement;
        var isTyping = activeEl && activeEl.tagName === 'INPUT';

        if (code === 65376 || code === 65385) {
            if (isTyping) {
                activeEl.blur();
            }
            return;
        }

        if (code === 10009 || code === 27) {
            e.preventDefault();
            if (isTyping) {
                activeEl.blur();
            } else {
                closeActiveModal();
            }
            return;
        }

        if (isTyping && code !== 38 && code !== 40 && code !== 13) {
            return;
        }

        var current = state.modalFocusedEl;
        var direction = null;

        if (code === 37) {
            direction = 'left';
        } else if (code === 39) {
            direction = 'right';
        } else if (code === 38) {
            direction = 'up';
        } else if (code === 40) {
            direction = 'down';
        }

        if (direction) {
            e.preventDefault();
            if (isTyping) {
                activeEl.blur();
            }
            var nextEl = null;
            var onNav = !!(current && current.classList.contains('nav-item'));
            if (state.activeModal === 'customize' && onNav && direction === 'right') {
                nextEl = getSectionEntry(state.customizeSection);
            } else {
                nextEl = findSpatialNext(current, direction);
                // Leaving a section to the left always returns to its own sidebar item
                if (
                    state.activeModal === 'customize' && nextEl && !onNav &&
                    nextEl.classList.contains('nav-item') &&
                    current && current.closest && current.closest('.settings-section')
                ) {
                    nextEl = getNavItem(state.customizeSection);
                }
            }
            if (nextEl) {
                setModalFocusEl(nextEl);
            }
            return;
        }

        if (code === 13) {
            e.preventDefault();
            if (!current) {
                return;
            }
            if (current.tagName === 'INPUT') {
                if (isTyping) {
                    current.blur();
                    var below = findSpatialNext(current, 'down');
                    if (below) {
                        setModalFocusEl(below);
                    }
                } else {
                    current.focus();
                }
            } else {
                current.click();
            }
        }
    }

    function handleMainKeydown(e) {
        noteUserActivity();

        // Any remote press wakes Ambient mode cleanly without firing the underlying button
        if (state.ambientActive) {
            e.preventDefault();
            exitAmbient();
            return;
        }

        var code = e.keyCode;
        var visible = state.visibleApps;

        if (dom.curtain.classList.contains('is-active') && code !== 10009 && code !== 27 && code !== 8) {
            e.preventDefault();
            return;
        }

        // Number keys 1-9 jump directly to & launch pinned tile 1-9
        if (!state.arrangeMode && code >= 49 && code <= 57) {
            var numIdx = code - 49;
            if (numIdx < visible.length) {
                e.preventDefault();
                state.focusZone = 'rail';
                state.focusedIndex = numIdx;
                applyMainFocus(0);
                launchFocusedApp();
            }
            return;
        }

        switch (code) {
            case 37: // Left
                e.preventDefault();
                if (state.focusZone === 'topbar') {
                    if (state.topbarIndex > 0) {
                        state.topbarIndex -= 1;
                        applyMainFocus(-1);
                    }
                } else if (state.focusZone === 'rail' && visible.length > 0) {
                    if (state.arrangeMode) {
                        swapFocusedTileOnRail(-1);
                    } else if (state.focusedIndex > 0) {
                        state.focusedIndex -= 1;
                        applyMainFocus(-1);
                    } else if (visible.length > 1) {
                        state.focusedIndex = visible.length - 1;
                        applyMainFocus(-1);
                    }
                }
                break;

            case 39: // Right
                e.preventDefault();
                if (state.focusZone === 'topbar') {
                    if (state.topbarIndex < state.topbarButtons.length - 1) {
                        state.topbarIndex += 1;
                        applyMainFocus(1);
                    }
                } else if (state.focusZone === 'rail' && visible.length > 0) {
                    if (state.arrangeMode) {
                        swapFocusedTileOnRail(1);
                    } else if (state.focusedIndex < visible.length - 1) {
                        state.focusedIndex += 1;
                        applyMainFocus(1);
                    } else if (visible.length > 1) {
                        state.focusedIndex = 0;
                        applyMainFocus(1);
                    }
                }
                break;

            case 38: // Up
                e.preventDefault();
                if (state.arrangeMode) {
                    setArrangeMode(false, false);
                } else if (state.focusZone !== 'topbar') {
                    state.focusZone = 'topbar';
                    applyMainFocus(0);
                }
                break;

            case 40: // Down
                e.preventDefault();
                if (state.focusZone === 'topbar' && visible.length > 0) {
                    state.focusZone = 'rail';
                    applyMainFocus(0);
                } else if (state.focusZone === 'rail' && visible.length > 0) {
                    if (!state.arrangeMode) {
                        setArrangeMode(true, false);
                    } else {
                        hideFocusedTileFromArrange();
                    }
                }
                break;

            case 13: // OK — immediate 0ms launch (works across IR, Bluetooth & WebSocket remotes)
                e.preventDefault();
                if (e.repeat) {
                    return;
                }
                if (state.focusZone === 'topbar') {
                    triggerTopbarAction(state.topbarIndex);
                } else if (state.arrangeMode) {
                    setArrangeMode(false, false);
                } else {
                    launchFocusedApp();
                }
                break;

            case 403: // Red -> Customize
            case 457: // Info
            case 67:  // 'C'
                e.preventDefault();
                openCustomizeModal();
                break;

            case 404: // Green -> Inputs
            case 73:  // 'I'
                e.preventDefault();
                openInputsModal();
                break;

            case 405: // Yellow -> Cycle Night Dimmer
                e.preventDefault();
                cycleNightDim();
                break;

            case 406: // Blue -> Ambient screen
                e.preventDefault();
                enterAmbient();
                break;

            case 10009: // Back
            case 27:    // Escape
            case 8:     // Backspace
                e.preventDefault();
                handleBackAction();
                break;

            default:
                break;
        }
    }

    function registerTizenKeys() {
        if (typeof global.tizen === 'undefined' || !global.tizen.tvinputdevice) {
            return;
        }
        var keys = [
            'Back', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'Info',
            '1', '2', '3', '4', '5', '6', '7', '8', '9'
        ];
        for (var i = 0; i < keys.length; i += 1) {
            try {
                global.tizen.tvinputdevice.registerKey(keys[i]);
            } catch (err) {
                // Ignore unsupported keys on minimalist remotes
            }
        }
    }

    /* ---------- Preference Cyclers ---------- */

    function cycleArrayValue(arr, current) {
        var idx = arr.indexOf(current);
        return arr[(idx + 1) % arr.length];
    }

    function cycleNightDim() {
        state.prefs.nightDim = cycleArrayValue(NIGHT_DIM_CYCLE, state.prefs.nightDim);
        AppStore.savePrefs(state.prefs);
        applyNightDimmer();
        syncPreferenceButtons();
        showToast('Night Dimmer: ' + formatNightDimLabel(state.prefs.nightDim), 2000);
    }

    function bindEvents() {
        dom.inputsBtn.addEventListener('click', function () {
            noteUserActivity();
            state.focusZone = 'topbar';
            state.topbarIndex = 0;
            applyMainFocus(0);
            openInputsModal();
        });

        dom.ambientBtn.addEventListener('click', function () {
            state.focusZone = 'topbar';
            state.topbarIndex = 1;
            applyMainFocus(0);
            enterAmbient();
        });

        dom.tvSettingsBtn.addEventListener('click', function () {
            noteUserActivity();
            if (state.arrangeMode) {
                setArrangeMode(false, true);
            }
            state.focusZone = 'topbar';
            state.topbarIndex = 2;
            applyMainFocus(0);
            triggerTopbarAction(2);
        });

        dom.customizeBtn.addEventListener('click', function () {
            noteUserActivity();
            state.focusZone = 'topbar';
            state.topbarIndex = 3;
            applyMainFocus(0);
            openCustomizeModal();
        });

        dom.ambientScreen.addEventListener('click', function () {
            exitAmbient();
        });

        dom.closeInputsBtn.addEventListener('click', closeActiveModal);
        dom.closeModalBtn.addEventListener('click', closeActiveModal);

        for (var n = 0; n < dom.navItems.length; n += 1) {
            dom.navItems[n].addEventListener('click', function () {
                var section = this.getAttribute('data-section');
                showCustomizeSection(section);
                var entry = getSectionEntry(section);
                setModalFocusEl(entry || this);
            });
        }

        for (var s = 0; s < dom.shortcutRows.length; s += 1) {
            dom.shortcutRows[s].addEventListener('mouseenter', function () {
                var hl = this.getAttribute('data-hl');
                if (hl && dom.remoteDiagram) {
                    dom.remoteDiagram.setAttribute('data-hl', hl);
                }
            });
            dom.shortcutRows[s].addEventListener('click', function () {
                var hl = this.getAttribute('data-hl');
                if (hl && dom.remoteDiagram) {
                    dom.remoteDiagram.setAttribute('data-hl', hl);
                }
            });
        }

        dom.autoReturnToggleBtn.addEventListener('click', function () {
            var next = !AppStore.isAutoReturnEnabled();
            AppStore.setAutoReturnEnabled(next);
            syncPreferenceButtons();
            setModalFocusEl(dom.autoReturnToggleBtn);
            showToast(
                next
                    ? 'On-TV Auto-Return ON — reopens Quiet Cinema on app exit or Home.'
                    : 'On-TV Auto-Return OFF.',
                2500
            );
        });

        dom.sortOrderBtn.addEventListener('click', function () {
            state.prefs.sortOrder = state.prefs.sortOrder === 'recent' ? 'custom' : 'recent';
            AppStore.savePrefs(state.prefs);
            syncPreferenceButtons();
            setModalFocusEl(dom.sortOrderBtn);
            showToast(
                state.prefs.sortOrder === 'recent'
                    ? 'Rail ordered by most recently opened.'
                    : 'Rail ordered by your custom layout.',
                2200
            );
        });

        dom.nightDimBtn.addEventListener('click', function () {
            cycleNightDim();
            setModalFocusEl(dom.nightDimBtn);
        });

        dom.ambientTimeoutBtn.addEventListener('click', function () {
            state.prefs.ambientMinutes = cycleArrayValue(AMBIENT_TIMEOUT_CYCLE, state.prefs.ambientMinutes);
            AppStore.savePrefs(state.prefs);
            syncPreferenceButtons();
            setModalFocusEl(dom.ambientTimeoutBtn);
            showToast('Screensaver starts after: ' + formatAmbientLabel(state.prefs.ambientMinutes), 2200);
        });

        dom.saverPreviewBtn.addEventListener('click', function () {
            enterAmbient();
        });

        dom.weatherUnitBtn.addEventListener('click', function () {
            state.prefs.tempUnit = cycleArrayValue(TEMP_UNIT_CYCLE, state.prefs.tempUnit);
            AppStore.savePrefs(state.prefs);
            state.weather = null;
            renderWeather();
            applyNightDimmer();
            syncPreferenceButtons();
            setModalFocusEl(dom.weatherUnitBtn);
            refreshWeatherIfDue(true);
            showToast('Header Weather: ' + formatTempUnitLabel(state.prefs.tempUnit), 2000);
        });

        dom.scanAppsBtn.addEventListener('click', function () {
            runTvAppScan(false);
        });

        dom.toggleBloatBtn.addEventListener('click', function () {
            state.showBloatInScan = !state.showBloatInScan;
            runTvAppScan(true);
            setModalFocusEl(dom.toggleBloatBtn);
        });

        dom.resetDefaultsBtn.addEventListener('click', function () {
            state.apps = AppStore.resetApps();
            renderManageList();
            setModalFocusEl(dom.resetDefaultsBtn);
            showToast('Restored your 6 default apps.', 2200);
        });

        dom.addCustomBtn.addEventListener('click', function () {
            addOrUpdateApp(dom.customNameInput.value, dom.customIdInput.value);
            setModalFocusEl(dom.addCustomBtn);
        });

        dom.modal.addEventListener('click', function (e) {
            if (e.target === dom.modal) {
                closeActiveModal();
            }
        });

        dom.inputsModal.addEventListener('click', function (e) {
            if (e.target === dom.inputsModal) {
                closeActiveModal();
            }
        });

        global.addEventListener('keydown', function (e) {
            // Any key wakes the screensaver (including a preview started from Customize)
            if (state.ambientActive) {
                e.preventDefault();
                state.lastBackHandledAt = Date.now();
                noteUserActivity();
                exitAmbient();
                return;
            }
            if (state.activeModal) {
                handleModalKeydown(e);
            } else {
                handleMainKeydown(e);
            }
        });

        document.addEventListener('focusin', function (e) {
            if (!state.activeModal || !e.target) {
                return;
            }
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') {
                setModalFocusEl(e.target);
            }
        });

        document.addEventListener('tizenhwkey', function (e) {
            if (e.keyName === 'back') {
                var activeEl = document.activeElement;
                if (state.activeModal && activeEl && activeEl.tagName === 'INPUT') {
                    activeEl.blur();
                    state.lastBackHandledAt = Date.now();
                    return;
                }
                handleBackAction();
            }
        });

        function onResume(fromRealReturn) {
            var now = Date.now();
            if (!fromRealReturn && state.launching && (now - state.launchStartedAt < 800)) {
                return;
            }
            if (now - state.lastResumeAt < 180) {
                return;
            }
            state.lastResumeAt = now;
            hideCurtain();
            exitAmbient();
            AppStore.stopWatch();
            AppStore.noteCurrentChannel();
            noteUserActivity();
            updateClock();
            applyNightDimmer();
            syncPreferenceButtons();
            refreshWeatherIfDue(false);
            if (fromRealReturn && state.prefs.sortOrder === 'recent' && !state.activeModal) {
                state.focusedIndex = 0;
                state.lastHeroKey = '';
                renderRail();
            }
        }

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                // App now covers the screen — drop the curtain immediately so our occluded
                // background buffer is already clean when Quiet Cinema resumes later.
                hideCurtain();
                exitAmbient();
                AppStore.detectExternalAppOpen(state.apps);
            } else {
                hideCurtain();
                onResume(true);
            }
        });

        global.addEventListener('appcontrol', function () { onResume(true); });
        global.addEventListener('focus', function () { onResume(false); });
        global.addEventListener('pageshow', function () { onResume(true); });

        global.addEventListener('resize', function () {
            measureTiles();
            positionFrame();
        });
    }

    /*
     * Single 15s housekeeping loop — skips all work while `document.hidden` is true so Quiet Cinema
     * uses 0% CPU while Netflix or YouTube plays in the foreground.
     */
    function housekeepingTick() {
        if (document.hidden) {
            return;
        }
        updateClock();
        applyNightDimmer();
        syncPreferenceButtons();
        refreshWeatherIfDue(false);

        if (state.ambientActive) {
            // Pixel-shift every ~45s (every 3rd 15s tick)
            if (Math.floor(Date.now() / 15000) % 3 === 0) {
                shiftAmbientCard();
            }
            return;
        }

        var timeoutMins = state.prefs.ambientMinutes;
        if (
            timeoutMins > 0 &&
            !state.activeModal &&
            !dom.curtain.classList.contains('is-active') &&
            (Date.now() - state.lastInteractionAt >= timeoutMins * 60 * 1000)
        ) {
            enterAmbient();
        }
    }

    function init() {
        cacheDom();
        registerTizenKeys();
        state.apps = AppStore.loadApps();
        AppStore.autoResolveInstalledIds(state.apps);

        updateClock();
        applyNightDimmer();
        syncPreferenceButtons();
        refreshWeatherIfDue(true);

        setInterval(housekeepingTick, 15000);

        bindEvents();
        renderRail();
    }

    global.addEventListener('load', init);
}(window));
