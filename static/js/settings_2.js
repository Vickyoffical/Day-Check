/* Day-Check Settings interactions
 * Development persistence: localStorage. Replace SettingsStore methods with Fetch API
 * calls when the Flask preferences endpoints are ready.
 */
(() => {
  "use strict";

  const STORAGE_KEY = "dayCheck.userSettings.v1";
  const root = document.querySelector(".dc-settings-page");
  if (!root) return;

  const DEFAULTS = {
    themeMode: "light", selectedTheme: "default-blue",
    compactMode: false, sidebarState: "expanded", defaultDashboardView: "dashboard",
    showQuotes: true, animationsEnabled: true, fontSize: "medium",
    startOfWeek: "monday", dailyTrackerView: "timeline", activityStatusFilter: "all",
    showCompletedActivities: true, highlightPriority: true, dailyProgressReminder: false,
    notifications: { dailyRoutine:false, upcomingActivity:false, missedActivity:false, dailySummary:false, weeklySummary:false },
    reminderTime: "08:00", notificationFrequency: "once",
    showProfileInfo: true, activityHistoryTracking: true
  };

  // Add themes here: no HTML or page-specific stylesheet changes are required.
  const THEMES = {
    "default-blue": { name:"Default Blue", mode:"light" },
    "midnight-dark": { name:"Midnight Dark", mode:"dark" },
    "forest-green": { name:"Forest Green", mode:"light" },
    "ocean-breeze": { name:"Ocean Breeze", mode:"light" },
    "lavender-dream": { name:"Lavender Dream", mode:"light" },
    "sunset-glow": { name:"Sunset Glow", mode:"light" }
  };

  const clone = value => JSON.parse(JSON.stringify(value));
  const mergeSettings = (saved) => ({
    ...clone(DEFAULTS), ...(saved || {}),
    notifications: { ...DEFAULTS.notifications, ...((saved && saved.notifications) || {}) }
  });

  const SettingsStore = {
    load() {
      try { return mergeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
      catch (error) { console.warn("Could not read Day-Check preferences.", error); return clone(DEFAULTS); }
    },
    save(value) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); return true; }
      catch (error) { console.error("Could not save Day-Check preferences.", error); return false; }
    },
    clear() { try { localStorage.removeItem(STORAGE_KEY); return true; } catch (error) { return false; } }
  };

  let savedSettings = SettingsStore.load();
  let draft = clone(savedSettings);
  let previewOriginalTheme = null;
  let previewThemeId = null;
  let dirty = false;
  let pendingConfirm = null;

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const feedback = $("#settingsFeedback");
  const saveState = $("#saveState");

  function effectiveMode(mode) {
    if (mode === "system") return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    return mode;
  }
  function applyTheme(themeId, mode = draft.themeMode) {
    const safeTheme = THEMES[themeId] ? themeId : "default-blue";
    root.dataset.theme = safeTheme;
    root.dataset.mode = effectiveMode(mode);
    root.dataset.modeChoice = mode;
    updateThemeCards(safeTheme);
  }
  function updateThemeCards(themeId) {
    $$("[data-theme-card]").forEach(card => {
      const selected = card.dataset.themeCard === themeId;
      card.classList.toggle("is-selected", selected);
      card.setAttribute("aria-current", selected ? "true" : "false");
    });
  }
  function setModeButtons(mode) {
    $$("[data-mode]").forEach(button => {
      const selected = button.dataset.mode === mode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }
  function applyDisplay(settings) {
    root.classList.toggle("compact-mode", !!settings.compactMode);
    root.classList.toggle("no-animations", !settings.animationsEnabled);
    root.classList.toggle("font-small", settings.fontSize === "small");
    root.classList.toggle("font-large", settings.fontSize === "large");
    root.classList.toggle("sidebar-collapsed", settings.sidebarState === "collapsed");
    $("#headerQuote").hidden = !settings.showQuotes;
    setModeButtons(settings.themeMode);
  }
  function renderControls(settings) {
    $$("[data-setting]").forEach(control => {
      const path = control.dataset.setting.split(".");
      let value = settings;
      path.forEach(key => { value = value == null ? undefined : value[key]; });
      if (control.type === "checkbox") control.checked = Boolean(value);
      else if (value !== undefined) control.value = value;
    });
    applyTheme(settings.selectedTheme, settings.themeMode);
    applyDisplay(settings);
  }
  function getPathValue(obj, path) {
    return path.split(".").reduce((value, key) => value == null ? undefined : value[key], obj);
  }
  function setPathValue(obj, path, value) {
    const parts = path.split(".");
    const last = parts.pop();
    const target = parts.reduce((node, key) => node[key] ||= {}, obj);
    target[last] = value;
  }
  function setDirty() {
    dirty = true;
    saveState.innerHTML = '<i class="bi bi-exclamation-circle"></i> Unsaved changes';
    saveState.classList.add("is-dirty");
    feedback.hidden = true;
  }
  function showFeedback(message, type = "success") {
    feedback.textContent = message;
    feedback.className = `dc-feedback ${type}`;
    feedback.hidden = false;
  }
  function updateControl(control) {
    const value = control.type === "checkbox" ? control.checked : control.value;
    setPathValue(draft, control.dataset.setting, value);
    if (control.dataset.setting === "themeMode") applyTheme(draft.selectedTheme, draft.themeMode);
    applyDisplay(draft);
    setDirty();
  }

  function cancelPreview() {
    if (previewOriginalTheme) {
      applyTheme(previewOriginalTheme, draft.themeMode);
      previewOriginalTheme = null;
      previewThemeId = null;
      $("#previewBanner").hidden = true;
    }
  }
  function previewTheme(themeId) {
    if (!THEMES[themeId]) return;
    if (!previewOriginalTheme) previewOriginalTheme = draft.selectedTheme;
    previewThemeId = themeId;
    applyTheme(themeId, draft.themeMode);
    $("#previewThemeName").textContent = THEMES[themeId].name;
    $("#previewBanner").hidden = false;
  }
  function applyPreview() {
    if (!previewThemeId) return;
    draft.selectedTheme = previewThemeId;
    cancelPreview();
    applyTheme(draft.selectedTheme, draft.themeMode);
    setDirty();
  }
  function applySelectedTheme(themeId) {
    if (!THEMES[themeId]) return;
    cancelPreview();
    draft.selectedTheme = themeId;
    applyTheme(themeId, draft.themeMode);
    setDirty();
  }

  function saveChanges() {
    cancelPreview();
    const ok = SettingsStore.save(draft);
    if (!ok) { showFeedback("Your browser could not store these preferences. Check storage settings and try again.", "error"); return; }
    savedSettings = clone(draft);
    dirty = false;
    saveState.innerHTML = '<i class="bi bi-cloud-check"></i> All changes saved';
    saveState.classList.remove("is-dirty");
    showFeedback("Your preferences have been saved on this device.");
  }
  function discardChanges() {
    cancelPreview();
    draft = clone(savedSettings);
    renderControls(draft);
    dirty = false;
    saveState.innerHTML = '<i class="bi bi-cloud-check"></i> All changes saved';
    saveState.classList.remove("is-dirty");
    showFeedback("Unsaved changes have been discarded.");
  }

  function confirmAction(title, message, actionLabel, callback) {
    $("#confirmTitle").textContent = title;
    $("#confirmMessage").textContent = message;
    $("#confirmAction").textContent = actionLabel;
    pendingConfirm = callback;
    const modalElement = $("#confirmModal");
    if (window.bootstrap && bootstrap.Modal) bootstrap.Modal.getOrCreateInstance(modalElement).show();
    else if (window.confirm(message)) { callback(); pendingConfirm = null; }
  }
  $("#confirmAction").addEventListener("click", () => {
    if (pendingConfirm) pendingConfirm();
    pendingConfirm = null;
    if (window.bootstrap && bootstrap.Modal) bootstrap.Modal.getOrCreateInstance($("#confirmModal")).hide();
  });

  $$("[data-setting]").forEach(control => {
    control.addEventListener("change", () => updateControl(control));
  });
  $$("[data-mode]").forEach(button => button.addEventListener("click", () => {
    draft.themeMode = button.dataset.mode;
    applyTheme(draft.selectedTheme, draft.themeMode);
    setModeButtons(draft.themeMode);
    setDirty();
  }));
  $$("[data-preview-theme]").forEach(button => button.addEventListener("click", () => previewTheme(button.dataset.previewTheme)));
  $$("[data-apply-theme]").forEach(button => button.addEventListener("click", () => applySelectedTheme(button.dataset.applyTheme)));
  $("#cancelPreview").addEventListener("click", cancelPreview);
  $("#applyPreview").addEventListener("click", applyPreview);
  $("#savePreferences").addEventListener("click", saveChanges);
  $("#discardChanges").addEventListener("click", discardChanges);

  const resetAll = () => {
    draft = clone(DEFAULTS);
    renderControls(draft);
    saveChanges();
    showFeedback("All application preferences have been restored to their defaults.");
  };
  $("#resetPreferences").addEventListener("click", () => confirmAction(
    "Reset application preferences?",
    "This will restore all Day-Check preference controls to their default values on this browser. Your routines and activity records will not be deleted.",
    "Reset preferences", resetAll
  ));
  $("#resetDefaultsTop").addEventListener("click", () => confirmAction(
    "Reset to default settings?",
    "Your current preference changes will be replaced with the default settings.",
    "Reset defaults", resetAll
  ));
  $("#clearDisplay").addEventListener("click", () => confirmAction(
    "Clear theme and display preferences?",
    "This will reset appearance and display choices only. Tracker, notification, and privacy preferences will remain unchanged.",
    "Clear display", () => {
      ["themeMode","selectedTheme","compactMode","sidebarState","showQuotes","animationsEnabled","fontSize"].forEach(key => draft[key] = clone(DEFAULTS[key]));
      renderControls(draft); saveChanges();
      showFeedback("Theme and display preferences have been cleared.");
    }
  ));

  // Placeholder until GET /settings/export-data is implemented.
  $("#downloadData").addEventListener("click", () => {
    showFeedback("Data export is not connected yet. Connect this button to GET /settings/export-data when the Flask endpoint is available.", "error");
  });
  $$("[data-placeholder-link]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    showFeedback(`${link.dataset.placeholderLink} page is not connected yet. Add the destination URL when it is available.`, "error");
  }));

  $("#headerThemeToggle").addEventListener("click", () => {
    draft.themeMode = effectiveMode(draft.themeMode) === "dark" ? "light" : "dark";
    applyTheme(draft.selectedTheme, draft.themeMode);
    setModeButtons(draft.themeMode);
    renderControls(draft);
    setDirty();
  });

  const sidebar = $("#appSidebar");
  const sidebarToggle = $("#sidebarToggle");
  sidebarToggle.addEventListener("click", () => {
    const open = sidebar.classList.toggle("mobile-open");
    sidebarToggle.setAttribute("aria-expanded", String(open));
  });
  $$(".dc-side-link").forEach(link => link.addEventListener("click", () => sidebar.classList.remove("mobile-open")));

  // System theme changes should update the active palette when System Default is selected.
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  systemTheme.addEventListener?.("change", () => {
    if (draft.themeMode === "system") applyTheme(draft.selectedTheme, "system");
  });

  window.addEventListener("beforeunload", event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  });

  // Future backend adapter: replace local SettingsStore calls with authenticated Fetch requests.
  // GET /settings/preferences -> hydrate draft/savedSettings from JSON.
  // POST /settings/preferences -> JSON.stringify(draft), credentials: "same-origin",
  //                               headers: {"Content-Type":"application/json"}.
  // POST /settings/reset -> reset server-side preferences after explicit confirmation.
  // GET /settings/export-data -> navigate to a server-generated download response.

  renderControls(draft);
})();
