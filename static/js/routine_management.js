document.addEventListener("DOMContentLoaded", () => {
  const routineModalEl = document.getElementById("routineModal");
  const routineModal = bootstrap.Modal.getOrCreateInstance(routineModalEl);
  const viewModal = bootstrap.Modal.getOrCreateInstance(document.getElementById("viewRoutineModal"));
  const deleteModal = bootstrap.Modal.getOrCreateInstance(document.getElementById("deleteRoutineModal"));
  const form = document.getElementById("routineForm");
  const formTitle = document.getElementById("routineModalTitle");
  const routineId = document.getElementById("routineId");
  const weekdaySection = document.getElementById("weekdaySection");
  const weekdayError = document.getElementById("weekdayError");
  const scheduleType = document.getElementById("scheduleType");
  const startDate = document.getElementById("startDate");
  const endDate = document.getElementById("endDate");
  const routineList = document.getElementById("routineList");
  const emptyState = document.getElementById("emptyState");
  const visibleCount = document.getElementById("visibleCount");

  const editUrl = (id) => window.DAY_CHECK_URLS.editTemplate.replace(/0(?=\/?$)/, String(id));
  const deleteUrl = (id) => window.DAY_CHECK_URLS.deleteTemplate.replace(/0(?=\/?$)/, String(id));
  const selectedDays = () => [...form.querySelectorAll('input[name="scheduled_days"]:checked')].map(input => input.value);
  const needsDaySelection = () => ["specific_days", "custom_schedule"].includes(scheduleType.value);

  function resetForm() {
    form.reset();
    routineId.value = "";
    form.action = window.DAY_CHECK_URLS.add;
    formTitle.textContent = "Add New Routine";
    form.classList.remove("was-validated");
    weekdayError.classList.add("d-none");
    form.querySelectorAll('input[name="scheduled_days"]').forEach(input => input.checked = false);
    updateWeekdayVisibility();
  }

  function updateWeekdayVisibility() {
    weekdaySection.classList.toggle("d-none", !needsDaySelection());
    if (!needsDaySelection()) weekdayError.classList.add("d-none");
  }

  function getTodayDate() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  const todayDate = getTodayDate();

  startDate.min = todayDate;
  endDate.min = todayDate;

  document.getElementById("addRoutineButton").addEventListener("click", resetForm);
  document.getElementById("emptyAddButton").addEventListener("click", resetForm);
  scheduleType.addEventListener("change", updateWeekdayVisibility);

  // Edit reuses the same form and posts to the selected record's Flask endpoint.
  document.querySelectorAll(".action-edit").forEach(button => {
    button.addEventListener("click", () => {
      resetForm();
      const data = JSON.parse(button.dataset.editRoutine);
      routineId.value = data.routine_id;
      form.action = editUrl(data.routine_id);
      formTitle.textContent = "Edit Routine";
      document.getElementById("routineName").value = data.routine_name || "";
      document.getElementById("routineDescription").value = data.description || "";
      document.getElementById("routineCategory").value = data.category || "";
      scheduleType.value = data.schedule_type || "";
      startDate.value = data.start_date || "";
      endDate.value = data.end_date || "";
      document.getElementById("scheduledTime").value = (data.scheduled_time || "").slice(0, 5);
      document.getElementById("routinePriority").value = data.priority || "medium";
      updateWeekdayVisibility();
      const days = Array.isArray(data.scheduled_days)
        ? data.scheduled_days
        : String(data.scheduled_days || "").split(",").map(day => day.trim()).filter(Boolean);
      form.querySelectorAll('input[name="scheduled_days"]').forEach(input => input.checked = days.includes(input.value));
      routineModal.show();
    });
  });

  // Validate dates and weekday selection before sending data to Flask.
  // Validate dates and weekday selection before sending data to Flask.
form.addEventListener("submit", event => {

    form.classList.add("was-validated");

    let valid = form.checkValidity();

    const today = getTodayDate();

    // Validate start date (cannot be in the past)
    if (startDate.value && startDate.value < today) {
        startDate.setCustomValidity("Start date cannot be in the past.");
        valid = false;
    } else {
        startDate.setCustomValidity("");
    }

    // Validate end date (cannot be in the past)
    if (endDate.value && endDate.value < today) {
        endDate.setCustomValidity("End date cannot be in the past.");
        valid = false;
    } else {
        endDate.setCustomValidity("");
    }

    // Validate end date against start date
    if (endDate.value && startDate.value && endDate.value < startDate.value) {
        endDate.setCustomValidity("End date cannot be earlier than start date.");
        valid = false;
    }

    // Validate weekday selection
    const daysValid = !needsDaySelection() || selectedDays().length > 0;

    weekdayError.classList.toggle("d-none", daysValid);

    if (!daysValid) valid = false;

    if (!valid) {
        event.preventDefault();
        event.stopPropagation();
    }
  });

  startDate.addEventListener("change", function () {

    // End date cannot be earlier than start date
    endDate.min = this.value > todayDate ? this.value : todayDate;

    // Clear invalid end date
    if (endDate.value && endDate.value < endDate.min) {
        endDate.value = "";
        endDate.setCustomValidity("");
    }
  });

  // View complete details without leaving the list.
  document.querySelectorAll(".action-view").forEach(button => {
    button.addEventListener("click", () => {
      const data = JSON.parse(button.dataset.viewRoutine);
      const details = [
        ["Routine Name", data.name], ["Description", data.description || "—"],
        ["Category", data.category], ["Schedule", (data.schedule_type || "").replaceAll("_", " ")],
        ["Selected Days", data.scheduled_days || "—"], ["Start Date", data.start_date],
        ["End Date", data.end_date || "Ongoing"], ["Scheduled Time", data.scheduled_time || "No fixed time"],
        ["Priority", data.priority], ["Status", data.status]
      ];
      document.getElementById("routineDetails").innerHTML = details.map(([label, value]) =>
        `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value ?? "—"))}</dd></div>`
      ).join("");
      document.getElementById("viewRoutineTitle").textContent = data.name || "Routine details";
      viewModal.show();
    });
  });

  // Confirm before posting a delete request to Flask.
  document.querySelectorAll(".action-delete").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById("deleteRoutineName").textContent = button.dataset.deleteName;
      document.getElementById("deleteRoutineForm").action = deleteUrl(button.dataset.deleteId);
      deleteModal.show();
    });
  });

  // Search, filter and sort the routines already rendered by Flask.
  const search = document.getElementById("routineSearch");
  const category = document.getElementById("categoryFilter");
  const status = document.getElementById("statusFilter");
  const sort = document.getElementById("sortRoutines");

  function applyFilters() {
    const cards = [...routineList.querySelectorAll(".routine-card")];
    const query = search.value.trim().toLowerCase();
    const categoryValue = category.value;
    const statusValue = status.value;
    let shown = cards.filter(card => {
      const matches = card.dataset.name.includes(query)
        && (!categoryValue || card.dataset.category === categoryValue)
        && (!statusValue || card.dataset.status === statusValue);
      card.classList.toggle("d-none", !matches);
      return matches;
    });

    shown.sort((a, b) => {
      if (sort.value === "name") return a.dataset.name.localeCompare(b.dataset.name);
      if (sort.value === "priority") {
        const order = { high: 0, medium: 1, low: 2 };
        return (order[a.dataset.priority] ?? 3) - (order[b.dataset.priority] ?? 3);
      }
      if (sort.value === "time") return a.dataset.time.localeCompare(b.dataset.time);
      return b.dataset.created.localeCompare(a.dataset.created);
    });
    shown.forEach(card => routineList.appendChild(card));
    visibleCount.textContent = shown.length;
    const noDatabaseRoutines = cards.length === 0;
    emptyState.classList.toggle("d-none", shown.length > 0);
    document.getElementById("emptyHeading").textContent = noDatabaseRoutines
      ? "No routines created yet." : "No matching routines.";
    document.getElementById("emptyMessage").textContent = noDatabaseRoutines
      ? "Start building your daily routine by adding your first habit or activity."
      : "Try changing your search or filters to find a routine.";
    document.getElementById("emptyAddButton").classList.toggle("d-none", !noDatabaseRoutines);
  }
  [search, category, status, sort].forEach(control => control.addEventListener("input", applyFilters));
  applyFilters();

  // Mobile sidebar and optional theme toggle. Theme preference is intentionally
  // in-memory only; persistence belongs in your app's existing settings module.
  const sidebarToggle = document.getElementById("sidebarToggle");
  const sidebar = document.getElementById("appSidebar");
  sidebarToggle.addEventListener("click", () => {
    const isOpen = sidebar.classList.toggle("open");
    sidebarToggle.setAttribute("aria-expanded", String(isOpen));
  });
  document.getElementById("themeToggle").addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const icon = document.querySelector("#themeToggle i");
    icon.className = document.body.classList.contains("dark-mode") ? "bi bi-sun" : "bi bi-moon-stars";
  });

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[char]));
  }
});
