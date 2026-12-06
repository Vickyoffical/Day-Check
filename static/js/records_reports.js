/* Day-Check Records & Reports
 * API contract and expected JSON shapes are documented in README.md.
 * No localStorage/sessionStorage or mock activity data is used.
 */
(() => {
  "use strict";
  const config = window.DAYCHECK_RECORDS_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const state = { page: 1, perPage: 10, historyTimer: null, charts: {}, period: "daily", customHistoryApplied: false, customReportApplied: false };
  const todayISO = () => new Date().toLocaleDateString("en-CA");
  const dateOnly = (d) => {
    const x = new Date(d); return Number.isNaN(x.getTime()) ? "—" : x.toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"});
  };
  const timeOnly = (d) => {
    if (!d) return "—";
    const x = new Date(d); return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"});
  };
  const safe = (value) => String(value ?? "—").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const queryString = (obj) => new URLSearchParams(Object.entries(obj).filter(([,v]) => v !== "" && v !== null && v !== undefined)).toString();

  async function fetchJSON(url) {
    const response = await fetch(url, { headers: { "Accept": "application/json" }, credentials: "same-origin" });
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try { const data = await response.json(); message = data.error || data.message || message; } catch (_) {}
      throw new Error(message);
    }
    return response.json();
  }
  function setSummary(prefix, data) {
    const map = prefix === "summary" ? {
      total: data.total_activities ?? data.total,
      completed: data.completed_activities ?? data.completed,
      skipped: data.skipped_activities ?? data.skipped,
      missed: data.missed_activities ?? data.missed,
      completion_rate: data.completion_rate
    } : {
      total: data.total_scheduled_activities ?? data.total,
      completed: data.completed_activities ?? data.completed,
      skipped: data.skipped_activities ?? data.skipped,
      missed: data.missed_activities ?? data.missed,
      completion_rate: data.completion_rate,
      average_daily_completion_rate: data.average_daily_completion_rate,
      best_day: data.best_performing_day ?? data.best_day,
      current_streak: data.current_streak,
      longest_streak: data.longest_streak
    };
    Object.entries(map).forEach(([key,value]) => {
      const node = document.querySelector(`[data-${prefix}="${key}"]`);
      if (node) node.textContent = value === null || value === undefined || value === "" ? "—" : (key.includes("rate") ? `${value}%` : (key.includes("streak") ? `${value} days` : value));
    });
  }
  function historyFilters() {
    const params = { q: $("historySearch").value.trim(), status: $("statusFilter").value, category: $("categoryFilter").value, sort: $("sortFilter").value, page: state.page, per_page: state.perPage };
    const preset = $("datePreset").value;
    const range = getPresetRange(preset);
    if (range) { params.start_date = range.start; params.end_date = range.end; }
    if (preset === "custom" && state.customHistoryApplied) {
      params.start_date = $("historyStart").value; params.end_date = $("historyEnd").value;
    }
    return params;
  }
  function getPresetRange(preset) {
    const now = new Date(), start = new Date(now), end = new Date(now);
    const iso = d => d.toLocaleDateString("en-CA");
    if (preset === "today") return {start:iso(now),end:iso(now)};
    if (preset === "yesterday") { start.setDate(start.getDate()-1); return {start:iso(start),end:iso(start)}; }
    if (preset === "last7") { start.setDate(start.getDate()-6); return {start:iso(start),end:iso(end)}; }
    if (preset === "last30") { start.setDate(start.getDate()-29); return {start:iso(start),end:iso(end)}; }
    if (preset === "thisMonth") { start.setDate(1); return {start:iso(start),end:iso(end)}; }
    if (preset === "lastMonth") { start.setDate(1); start.setMonth(start.getMonth()-1); end.setDate(0); return {start:iso(start),end:iso(end)}; }
    return null;
  }
  function renderRows(records) {
    const body = $("historyTableBody");
    if (!records.length) {
      body.innerHTML = `<tr><td colspan="8" class="rr-empty"><i class="bi bi-journal-x"></i><strong>No activity records found.</strong><span>Your activity history will appear here once you start tracking your daily routines.</span></td></tr>`;
      return;
    }
    body.innerHTML = records.map(r => {
      const status = String(r.status || r.completion_status || "pending").toLowerCase();
      const priority = String(r.priority || "—").toLowerCase();
      return `<tr>
        <td>${safe(dateOnly(r.activity_date || r.date))}</td>
        <td><span class="activity-name">${safe(r.activity_name || r.routine_name)}</span></td>
        <td><span class="activity-category">${safe(r.category)}</span></td>
        <td>${safe(r.scheduled_time || "—")}</td>
        <td>${safe(r.completed_at ? timeOnly(r.completed_at) : "—")}</td>
        <td><span class="rr-status ${safe(status)}">${safe(status.charAt(0).toUpperCase()+status.slice(1))}</span></td>
        <td><span class="rr-priority ${safe(priority)}">${safe(priority === "—" ? "—" : priority.charAt(0).toUpperCase()+priority.slice(1))}</span></td>
        <td><button class="rr-view-btn" type="button" data-record-id="${safe(r.record_id ?? r.id)}">Details</button></td>
      </tr>`;
    }).join("");
  }
  function renderPagination(meta) {
    const total = Number(meta.total ?? 0), pages = Number(meta.pages ?? Math.ceil(total/state.perPage) ?? 0);
    const page = Number(meta.page ?? state.page);
    $("paginationInfo").textContent = total ? `Showing ${Math.min((page-1)*state.perPage+1,total)}–${Math.min(page*state.perPage,total)} of ${total} records` : "No records to display";
    const nav = $("historyPagination");
    if (pages <= 1) { nav.innerHTML = ""; return; }
    const item = (label,p,disabled,active=false) => `<li class="page-item ${disabled?"disabled":""} ${active?"active":""}"><button class="page-link" type="button" data-page="${p}" ${disabled?"disabled":""}>${label}</button></li>`;
    let out = item("‹",page-1,page<=1);
    for (let p=Math.max(1,page-2);p<=Math.min(pages,page+2);p++) out += item(p,p,false,p===page);
    out += item("›",page+1,page>=pages);
    nav.innerHTML = out;
  }
  async function loadHistory() {
    const body = $("historyTableBody");
    body.innerHTML = `<tr><td colspan="8" class="rr-loading"><span class="spinner-border spinner-border-sm me-2"></span>Loading activity history…</td></tr>`;
    try {
      const data = await fetchJSON(`${config.historyUrl}?${queryString(historyFilters())}`);
      const records = Array.isArray(data.records) ? data.records : [];
      renderRows(records);
      renderPagination(data.pagination || {total:data.total ?? records.length,page:state.page,pages:data.pages});
      $("historyCount").textContent = `${data.total ?? records.length} historical ${((data.total ?? records.length) === 1) ? "record" : "records"}`;
      if (data.summary) setSummary("summary", data.summary);
      $("historyFilterMessage").textContent = data.message || "";
    } catch (error) {
      body.innerHTML = `<tr><td colspan="8" class="rr-empty"><i class="bi bi-cloud-slash"></i><strong>Activity history is unavailable.</strong><span>${safe(error.message)}. Check the Flask history endpoint and try again.</span></td></tr>`;
      $("historyCount").textContent = "Unable to load records";
      $("paginationInfo").textContent = "—"; $("historyPagination").innerHTML = "";
    }
  }
  function periodRange(period) {
    const now = new Date(), start = new Date(now), end = new Date(now), iso = d => d.toLocaleDateString("en-CA");
    if (period === "daily") return {start:iso(now),end:iso(now)};
    if (period === "weekly") { const day = (now.getDay()+6)%7; start.setDate(now.getDate()-day); return {start:iso(start),end:iso(end)}; }
    if (period === "monthly") { start.setDate(1); return {start:iso(start),end:iso(end)}; }
    return {start:$("reportStart").value,end:$("reportEnd").value};
  }
  function currentReportParams() {
    const range = periodRange(state.period);
    return {period:state.period,start_date:range.start,end_date:range.end};
  }
  async function loadReports() {
    const params = currentReportParams();
    $("periodCaption").textContent = params.start_date && params.end_date ? `${dateOnly(params.start_date)} – ${dateOnly(params.end_date)}` : "Select a valid date range";
    if (!params.start_date || !params.end_date || params.start_date > params.end_date) {
      $("periodCaption").textContent = "Choose a valid start and end date"; return;
    }
    try {
      const [stats, charts] = await Promise.all([
        fetchJSON(`${config.statisticsUrl}?${queryString(params)}`),
        fetchJSON(`${config.chartsUrl}?${queryString(params)}`)
      ]);
      setSummary("stat", stats.statistics || stats);
      renderCharts(charts);
    } catch (error) {
      setSummary("stat", {});
      showChartEmpty("Progress data unavailable. " + error.message);
    }
  }
  function showChartEmpty(message) {
    document.querySelectorAll(".rr-chart-area").forEach(area => {
      const canvas = area.querySelector("canvas"), empty = area.querySelector(".rr-chart-empty");
      if (canvas) canvas.hidden = true;
      if (empty) { empty.hidden = false; empty.textContent = message; }
    });
  }
  function chartEmpty(canvasId, empty) {
    const canvas = $(canvasId), note = canvas.parentElement.querySelector(".rr-chart-empty");
    const hasData = Array.isArray(empty) ? empty.length > 0 : !!empty;
    canvas.hidden = !hasData; note.hidden = hasData;
    return hasData;
  }
  function destroyChart(key) { if (state.charts[key]) { state.charts[key].destroy(); delete state.charts[key]; } }
  function makeChart(key,id,type,data,options) {
    destroyChart(key);
    state.charts[key] = new Chart($(id), {type,data,options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{usePointStyle:true,boxWidth:7,font:{family:"DM Sans",size:10},color:"#7c8699"}}},...options}});
  }
  function renderCharts(payload) {
    const trend = payload.daily_completion_trend || {};
    if (chartEmpty("completionTrendChart", trend.labels?.length)) makeChart("trend","completionTrendChart","line",{labels:trend.labels,datasets:[{label:"Completion",data:trend.values,borderColor:"#3157D5",backgroundColor:"rgba(49,87,213,.10)",fill:true,tension:.35,pointRadius:3}]},{scales:{y:{beginAtZero:true,max:100,ticks:{callback:v=>v+"%"},grid:{color:"#f0f2f7"}},x:{grid:{display:false}}}});
    const dist = payload.status_distribution || {};
    const distLabels = ["Completed","Skipped","Pending","Missed"], distValues = distLabels.map(k => Number(dist[k.toLowerCase()] ?? 0));
    if (chartEmpty("statusDistributionChart", distValues.some(v=>v>0))) makeChart("distribution","statusDistributionChart","doughnut",{labels:distLabels,datasets:[{data:distValues,backgroundColor:["#42B883","#E9A24B","#8295E6","#D97891"],borderWidth:0,hoverOffset:5}]},{cutout:"68%",plugins:{legend:{position:"bottom",labels:{padding:15}}}});
    const cats = payload.category_summary || {};
    const catLabels = cats.labels || [], catValues = cats.values || [];
    if (chartEmpty("categorySummaryChart",catLabels.length)) makeChart("category","categorySummaryChart","bar",{labels:catLabels,datasets:[{label:"Activities",data:catValues,backgroundColor:"#8175DB",borderRadius:6,maxBarThickness:32}]},{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0},grid:{color:"#f0f2f7"}},x:{grid:{display:false}}}});
    const grouped = payload.grouped_progress || {};
    if (chartEmpty("groupedProgressChart",grouped.labels?.length)) makeChart("grouped","groupedProgressChart","bar",{labels:grouped.labels,datasets:[{label:"Completed",data:grouped.completed,backgroundColor:"#42B883",borderRadius:5},{label:"Scheduled",data:grouped.total,backgroundColor:"#dfe4f7",borderRadius:5}]},{scales:{y:{beginAtZero:true,ticks:{precision:0},grid:{color:"#f0f2f7"}},x:{grid:{display:false}}}});
  }
  async function openDetails(recordId) {
    const content = $("activityDetailsContent");
    content.innerHTML = `<div class="rr-loading"><span class="spinner-border spinner-border-sm me-2"></span>Loading record details…</div>`;
    bootstrap.Modal.getOrCreateInstance($("activityDetailsModal")).show();
    try {
      const url = config.detailUrlTemplate.replace(/0(?=$)/, encodeURIComponent(recordId));
      const data = await fetchJSON(url), r = data.record || data;
      const fields = [
        ["Activity name",r.activity_name || r.routine_name],["Activity date",dateOnly(r.activity_date || r.date)],
        ["Category",r.category],["Scheduled time",r.scheduled_time],["Completion time",r.completed_at ? timeOnly(r.completed_at) : "—"],
        ["Priority",r.priority],["Completion status",r.status || r.completion_status]
      ];
      content.innerHTML = `<div class="rr-detail-grid">${fields.map(([k,v])=>`<div class="rr-detail-item"><small>${safe(k)}</small><strong>${safe(v)}</strong></div>`).join("")}<div class="rr-detail-item rr-detail-description"><small>Description</small><strong>${safe(r.description || "No description was saved for this activity.")}</strong></div></div>`;
    } catch(error) { content.innerHTML = `<div class="rr-empty"><i class="bi bi-exclamation-circle"></i><strong>Unable to load activity details.</strong><span>${safe(error.message)}</span></div>`; }
  }
  function exportReport() {
    const type = $("exportType").value, format = $("exportFormat").value;
    const params = {report_type:type,format};
    if (type === "custom") {
      params.start_date = $("exportStart").value; params.end_date = $("exportEnd").value;
      if (!params.start_date || !params.end_date || params.start_date > params.end_date) { $("exportMessage").textContent = "Choose a valid custom start and end date."; return; }
    } else {
      const range = periodRange(type); params.start_date = range.start; params.end_date = range.end;
    }
    const base = format === "pdf" ? config.pdfUrl : config.csvUrl;
    $("exportMessage").textContent = "Preparing your report…";
    // Browser navigation lets Flask return a real attachment; errors should be handled by the endpoint.
    window.location.assign(`${base}?${queryString(params)}`);
    $("exportMessage").textContent = "Your report request has been sent to the server.";
  }

  function init() {
    $("todayLabel").textContent = new Date().toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
    const quotes = ["Small steps every day lead to remarkable change.","Consistency turns effort into achievement.","Your progress is built one day at a time.","Look back with pride. Keep moving forward."];
    $("motivationalQuote").textContent = quotes[new Date().getDate() % quotes.length];
    $("sidebarToggle").addEventListener("click", () => {
      const open = $("rrSidebar").classList.toggle("open");
      $("sidebarToggle").setAttribute("aria-expanded",String(open));
    });
    $("themeToggle").addEventListener("click", () => document.body.classList.toggle("rr-dark-preview"));
    ["historySearch","statusFilter","categoryFilter","sortFilter"].forEach(id => $(id).addEventListener(id==="historySearch"?"input":"change", () => {
      state.page=1; clearTimeout(state.historyTimer); state.historyTimer=setTimeout(loadHistory,id==="historySearch"?300:0);
    }));
    $("datePreset").addEventListener("change", () => {
      $("customHistoryDates").hidden = $("datePreset").value !== "custom";
      state.customHistoryApplied = false; state.page=1;
      if ($("datePreset").value !== "custom") loadHistory();
    });
    $("applyHistoryDates").addEventListener("click", () => {
      if (!$("historyStart").value || !$("historyEnd").value || $("historyStart").value > $("historyEnd").value) { $("historyFilterMessage").textContent="Choose a valid start and end date."; return; }
      state.customHistoryApplied=true;state.page=1;loadHistory();
    });
    $("clearFilters").addEventListener("click", () => {
      $("historySearch").value="";$("datePreset").value="all";$("statusFilter").value="";$("categoryFilter").value="";$("sortFilter").value="newest";
      $("historyStart").value="";$("historyEnd").value="";$("customHistoryDates").hidden=true;state.customHistoryApplied=false;state.page=1;loadHistory();
    });
    $("refreshHistory").addEventListener("click",loadHistory);
    $("historyPagination").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(!b)return;state.page=Number(b.dataset.page);loadHistory();});
    $("historyTableBody").addEventListener("click",e=>{const b=e.target.closest("[data-record-id]");if(b)openDetails(b.dataset.recordId);});
    document.querySelectorAll("[data-period]").forEach(btn=>btn.addEventListener("click",()=>{
      document.querySelectorAll("[data-period]").forEach(b=>b.classList.toggle("active",b===btn));
      state.period=btn.dataset.period;$("reportCustomDates").hidden=state.period!=="custom";state.customReportApplied=false;
      if(state.period!=="custom")loadReports();
    }));
    $("applyReportDates").addEventListener("click",()=>{
      if(!$("reportStart").value||!$("reportEnd").value||$("reportStart").value>$("reportEnd").value){$("periodCaption").textContent="Choose a valid start and end date";return;}
      state.customReportApplied=true;loadReports();
    });
    $("exportType").addEventListener("change",()=>{
      const custom=$("exportType").value==="custom";$("exportStartWrap").hidden=!custom;$("exportEndWrap").hidden=!custom;
    });
    $("generateReport").addEventListener("click",exportReport);
    loadHistory();loadReports();
  }
  document.addEventListener("DOMContentLoaded",init);
})();
