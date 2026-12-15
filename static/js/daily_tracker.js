(() => {
  "use strict";
  const cfg = window.DAY_CHECK_TRACKER || {};
  const $ = (id) => document.getElementById(id);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let selected = new Date(today);
  let activities = [];
  const quotes = [
    "Success is the sum of small efforts, repeated day in and day out.",
    "You do not rise to the level of your goals; you fall to the level of your systems.",
    "Small daily improvements are the key to staggering long-term results.",
    "The secret of getting ahead is getting started.",
  ];
  $("dtQuote").textContent = quotes[Math.floor(Math.random() * quotes.length)];

  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parseDate = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const sameDay = (a, b) => iso(a) === iso(b);
  const fmtDate = (d) =>
    d.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const apiDate = () => iso(selected);
  const statusName = (a) => a.status || "pending";
  const isFuture = () => selected > today;
  const category = (a) => a.category || "Other";
  const timeLabel = (a) =>
    a.scheduled_time ? formatTime(a.scheduled_time) : "Flexible";
  function formatTime(t) {
    if (!t) return "Flexible";
    const p = String(t).split(":");
    if (p.length < 2) return t;
    const d = new Date();
    d.setHours(+p[0], +p[1], 0, 0);
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function updateDateUI() {
    $("dtDate").value = apiDate();
    $("dtDate").max = "";
    $("dtDateLabel").textContent = sameDay(selected, today)
      ? "Today"
      : fmtDate(selected);
    $("dtDateSub").textContent = sameDay(selected, today)
      ? "Your plan for today"
      : selected.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        });
    $("dtNext").disabled = sameDay(selected, today) || selected > today;
  }
  function showToast(msg, error = false) {
    const el = document.createElement("div");
    el.className = "dt-toast" + (error ? " error" : "");
    el.textContent = msg;
    $("dtToastRegion").append(el);
    setTimeout(() => el.remove(), 3200);
  }
  function renderSummary() {
    const total = activities.length,
      completed = activities.filter(
        (a) => statusName(a) === "completed",
      ).length,
      skipped = activities.filter((a) => statusName(a) === "skipped").length,
      missed = activities.filter((a) => statusName(a) === "missed").length;
    const pending = activities.filter(
        (a) => statusName(a) === "pending",
      ).length,
      pct = total ? Math.round((completed / total) * 100) : 0;
    $("dtTotal").textContent = total;
    $("dtCompleted").textContent = completed;
    $("dtPending").textContent = pending;
    $("dtSkipped").textContent = skipped;
    $("dtPercent").textContent = pct + "%";
    $("dtProgressBar").style.width = pct + "%";
    $("dtProgress").setAttribute("aria-valuenow", pct);
    $("dtProgressCount").textContent =
      `${completed} of ${total} activities completed`;
    $("dtRemaining").textContent = total
      ? `${pending + skipped + missed} remaining / not completed`
      : "No activities scheduled";
    $("dtProgressMessage").textContent = total
      ? pct === 100
        ? "Wonderful work — you completed everything scheduled!"
        : "Keep going. Every small action builds consistency."
      : "Add routines in Routine Management to build your daily plan.";
  }
  function renderFilters() {
    const select = $("dtCategory"),
      old = select.value;
    const cats = [...new Set(activities.map(category))].sort();
    select.innerHTML =
      '<option value="all">All categories</option>' +
      cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if (cats.includes(old)) select.value = old;
  }
  function card(a) {
    const st = statusName(a),
      id = encodeURIComponent(a.routine_id ?? a.id),
      priority = (a.priority || "Medium").toLowerCase();
    const desc = a.description
      ? `<p class="dt-activity-desc">${esc(a.description)}</p>`
      : "";
    const completedAt =
      st === "completed" && a.completed_at
        ? `<small>Completed ${esc(new Date(a.completed_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))}</small>`
        : "";
    const status = `<span class="dt-status status-${esc(st)}">${esc(st)}</span>`;
    const buttons = isFuture()
      ? '<span class="dt-chip">Upcoming</span>'
      : `
      ${st !== "completed" ? `<button class="btn btn-primary-custom" data-action="completed" data-id="${id}"><i class="bi bi-check2"></i> Complete</button>` : ""}
      ${st !== "skipped" && st !== "missed" ? `<button class="btn btn-outline-custom" data-action="skipped" data-id="${id}"><i class="bi bi-skip-forward"></i> Skip</button>` : ""}
      ${st !== "pending" ? `<button class="btn btn-outline-custom" data-action="pending" data-id="${id}">Undo</button>` : ""}
    `;
    return `<article class="dt-activity ${st === "completed" ? "is-completed" : ""} ${st === "skipped" || st === "missed" ? "is-skipped" : ""} ${!a.scheduled_time ? "dt-flexible" : ""}">
      <div class="dt-time">${esc(timeLabel(a))}<small>${a.scheduled_time ? "Scheduled" : "No fixed time"}</small></div>
      <div class="dt-activity-main"><div class="dt-activity-title"><strong>${esc(a.name || a.title || "Untitled routine")}</strong>${status}</div>${desc}
        <div class="dt-meta"><span class="dt-chip">${esc(category(a))}</span><span class="dt-chip dt-priority-${esc(priority)}">${esc(a.priority || "Medium")} priority</span>${completedAt}</div></div>
      <div class="dt-actions"><button class="btn btn-outline-custom" data-action="details" data-id="${id}"><i class="bi bi-eye"></i> Details</button>${buttons}</div>
    </article>`;
  }
  function renderFocus() {
    const focus = activities.filter(
      (a) => (a.priority || "").toLowerCase() === "high",
    );
    $("dtFocusCount").textContent =
      `${focus.length} ${focus.length === 1 ? "priority" : "priorities"}`;
    $("dtFocusList").innerHTML = focus.length
      ? focus
          .slice(0, 6)
          .map(
            (a) =>
              `<div class="dt-focus-item"><span class="dt-focus-symbol"><i class="bi bi-lightning-charge"></i></span><div><strong>${esc(a.name || a.title)}</strong><small>${esc(timeLabel(a))} · ${esc(statusName(a))}</small></div></div>`,
          )
          .join("")
      : '<div class="dt-focus-empty">No high-priority routines scheduled for this date. You can set priority in Routine Management.</div>';
  }
  function renderActivities() {
    const cat = $("dtCategory").value,
      st = $("dtStatus").value;
    const list = activities.filter(
      (a) =>
        (cat === "all" || category(a) === cat) &&
        (st === "all" || statusName(a) === st),
    );
    if (!list.length) {
      $("dtActivityGroups").innerHTML =
        `<div class="dt-empty"><i class="bi bi-calendar2-check"></i>${activities.length ? "No activities match these filters." : "No routines are scheduled for this date yet."}<br><span>${activities.length ? "Try changing the category or status filter." : "Create or schedule routines in Routine Management and they will appear here."}</span></div>`;
      return;
    }
    const groups = [
      [
        "Morning",
        (a) => a.scheduled_time && +a.scheduled_time.slice(0, 2) < 12,
      ],
      [
        "Afternoon",
        (a) =>
          a.scheduled_time &&
          +a.scheduled_time.slice(0, 2) >= 12 &&
          +a.scheduled_time.slice(0, 2) < 17,
      ],
      [
        "Evening",
        (a) => a.scheduled_time && +a.scheduled_time.slice(0, 2) >= 17,
      ],
      ["Flexible activities", (a) => !a.scheduled_time],
    ];
    $("dtActivityGroups").innerHTML = groups
      .map(([name, test]) => {
        const items = list
          .filter(test)
          .sort((a, b) =>
            (a.scheduled_time || "").localeCompare(b.scheduled_time || ""),
          );
        return items.length
          ? `<div class="dt-period">${name}<small>${items.length} ${items.length === 1 ? "activity" : "activities"}</small></div><div class="dt-timeline">${items.map(card).join("")}</div>`
          : "";
      })
      .join("");
  }
  async function load() {
    updateDateUI();
    $("dtActivityGroups").innerHTML =
      '<div class="dt-loading"><span class="spinner-border spinner-border-sm"></span> Loading your schedule…</div>';
    try {
      const r = await fetch(
        `${cfg.apiUrl}?date=${encodeURIComponent(apiDate())}`,
        { headers: { Accept: "application/json" } },
      );
      if (!r.ok)
        throw new Error(
          (await r.json().catch(() => ({}))).error ||
            "Could not load the daily schedule.",
        );
      const data = await r.json();
      activities = Array.isArray(data.activities) ? data.activities : [];
      activities.sort((a, b) =>
        (a.scheduled_time || "99:99").localeCompare(
          b.scheduled_time || "99:99",
        ),
      );
      renderSummary();
      renderFilters();
      renderFocus();
      renderActivities();
    } catch (e) {
      activities = [];
      renderSummary();
      renderFocus();
      $("dtActivityGroups").innerHTML =
        `<div class="dt-empty"><i class="bi bi-exclamation-circle"></i>${esc(e.message)}<br><span>Check that the Daily Tracker API route is configured.</span></div>`;
    }
  }
  async function changeStatus(id, status) {
    const url = cfg.statusUrl.replace("__ROUTINE_ID__", encodeURIComponent(id));
    try {
      const r = await fetch(url, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ date: apiDate(), status }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Status update failed.");
      showToast(data.message || "Activity status updated.");
      await load();
    } catch (e) {
      showToast(e.message, true);
    }
  }
  // function showDetails(id){
  //   const a=activities.find(x=>String(x.routine_id??x.id)===String(id));if(!a)return;
  //   $("dtModalTitle").textContent=a.name||a.title||"Activity details";
  //   $("dtModalBody").innerHTML=`<p>${esc(a.description||"No description provided.")}</p><div class="dt-meta"><span class="dt-chip">${esc(category(a))}</span><span class="dt-chip">${esc(a.priority||"Medium")} priority</span><span class="dt-chip">${esc(timeLabel(a))}</span><span class="dt-status status-${esc(statusName(a))}">${esc(statusName(a))}</span></div>${a.completed_at?`<p class="mt-3 mb-0 small text-muted">Completed at ${esc(new Date(a.completed_at).toLocaleString())}</p>`:""}`;
  //   bootstrap.Modal.getOrCreateInstance($("dtDetailsModal")).show();
  // }
  // $("dtPrev").addEventListener("click",()=>{selected.setDate(selected.getDate()-1);load();});
  // $("dtNext").addEventListener("click",()=>{const d=new Date(selected);d.setDate(d.getDate()+1);if(d<=today){selected=d;load();}});
  // $("dtToday").addEventListener("click",()=>{selected=new Date(today);load();});
  // $("dtDate").addEventListener("change",e=>{if(e.target.value){const d=parseDate(e.target.value);if(d<=today){selected=d;load();}else{e.target.value=apiDate();showToast("Future dates are view-only.",true);}}});
  // $("dtCategory").addEventListener("change",renderActivities);$("dtStatus").addEventListener("change",renderActivities);
  // $("dtActivityGroups").addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;const {action,id}=b.dataset;if(action==="details")showDetails(decodeURIComponent(id));else changeStatus(decodeURIComponent(id),action);});
  // $("dtFocusList").addEventListener("click",()=>{});
  // $("dtSidebarToggle")?.addEventListener("click",()=>$("dtSidebar").classList.toggle("open"));
  // load();
})();
