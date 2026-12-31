// ============================================
// STAFF MANAGEMENT - ENHANCED FEATURES
// ============================================

// Global variables for staff management
let allStaffData = [];
let filteredStaffData = [];
let currentPageData = [];
let selectedStaffIds = new Set();
let currentPage = 1;
let rowsPerPage = 10;
let sortColumn = "name";
let sortDirection = "asc";
// Set once the admin clicks a sortable column; the sort is then re-applied
// whenever the list is filtered or reloaded.
let staffSortActive = false;

// Staff Management State
const staffFilters = {
  search: "",
  unit: "",
  location: "",
  invitation: "",
};

// Tracks whether the user manually picked a jantina in the currently open
// modal, so name-based auto-detection doesn't clobber a manual choice.
let jantinaManuallySet = false;

// ============================================
// GENDER (JANTINA) HELPERS
// ============================================
// Mirrors the server-side detection in lib/db.js: BINTI -> perempuan,
// BIN -> lelaki (checked in that order since "BINTI" also contains "BIN").
function detectGenderFromName(name) {
  if (!name) return "";
  const upper = name.toUpperCase();
  if (/\bBINTI\b/.test(upper)) return "P";
  if (/\bBIN\b/.test(upper)) return "L";
  return "";
}

function getGenderIcon(jantina) {
  if (jantina === "L") {
    return '<i class="ri-men-line text-blue" title="Lelaki"></i>';
  }
  if (jantina === "P") {
    return '<i class="ri-women-line text-pink" title="Perempuan"></i>';
  }
  return '<i class="ri-user-line faint" title="Tidak diketahui"></i>';
}

// ============================================
// LOAD STAFF DATA FROM API
// ============================================
async function loadStaffData() {
  const loadingIndicator = document.getElementById("staffLoadingIndicator");
  const tableContainer = document.getElementById("staffTableContainer");
  const cardsContainer = document.getElementById("staffCardsContainer");
  const emptyState = document.getElementById("staffEmptyState");

  // Reloading after a save/delete/bulk action (or switching back to the
  // tab) refreshes in place: same page, sort and filters, and the list isn't
  // hidden behind the spinner, so the scroll position doesn't jump.
  const refreshing = allStaffData.length > 0;

  try {
    if (!refreshing) {
      if (loadingIndicator) loadingIndicator.classList.remove("hidden");
      if (tableContainer) tableContainer.classList.add("hidden");
      if (cardsContainer) cardsContainer.classList.add("hidden");
      if (emptyState) emptyState.classList.add("hidden");
    }

    const response = await fetch("/api/get-staff");
    const data = await response.json();

    if (data.success && data.staff) {
      allStaffData = data.staff;
      filteredStaffData = [...allStaffData];

      // Populate filter dropdowns
      populateFilterDropdowns();

      // Update stats
      updateStaffStats();

      // Apply current filters and pagination
      applyStaffFilters({ keepPage: refreshing });

      if (loadingIndicator) loadingIndicator.classList.add("hidden");

      if (allStaffData.length === 0) {
        if (emptyState) emptyState.classList.remove("hidden");
      } else {
        if (tableContainer) tableContainer.classList.remove("hidden");
        if (cardsContainer) cardsContainer.classList.remove("hidden");
      }
    } else {
      throw new Error(data.error || "Failed to load staff data");
    }
  } catch (error) {
    console.error("Error loading staff data:", error);
    if (loadingIndicator) loadingIndicator.classList.add("hidden");
    if (emptyState) emptyState.classList.remove("hidden");
    showToast("Gagal memuat data staf: " + error.message, "error");
  }
}

// ============================================
// POPULATE FILTER DROPDOWNS
// ============================================
function populateFilterDropdowns() {
  const units = [
    ...new Set(allStaffData.map((s) => s.unit).filter(Boolean)),
  ].sort();
  const locations = [
    ...new Set(allStaffData.map((s) => s.location).filter(Boolean)),
  ].sort();

  const filterUnit = document.getElementById("filterUnit");
  const filterLocation = document.getElementById("filterLocation");

  if (filterUnit) {
    filterUnit.innerHTML = '<option value="">Unit: Semua</option>';
    units.forEach((unit) => {
      const option = document.createElement("option");
      option.value = unit;
      option.textContent = unit;
      filterUnit.appendChild(option);
    });
  }

  if (filterLocation) {
    filterLocation.innerHTML = '<option value="">Lokasi: Semua</option>';
    locations.forEach((location) => {
      const option = document.createElement("option");
      option.value = location;
      option.textContent = location;
      filterLocation.appendChild(option);
    });
  }

  // Rebuilding the options resets the selects; show the active filters again.
  if (filterUnit) filterUnit.value = units.includes(staffFilters.unit) ? staffFilters.unit : "";
  if (filterLocation) filterLocation.value = locations.includes(staffFilters.location) ? staffFilters.location : "";
}

// ============================================
// UPDATE STATS DASHBOARD
// ============================================
function updateStaffStats() {
  // Total / Jemputan / Wakil / Tiada Jemputan count active staff only, so
  // Total = Jemputan + Wakil + Tiada Jemputan; Tidak Aktif staff are counted
  // once, under Berhenti/Pindah.
  const activeStaff = filteredStaffData.filter((s) => s.active !== false);
  const inactiveStaff = filteredStaffData.length - activeStaff.length;
  const totalStaff = activeStaff.length;
  const invitedStaff = activeStaff.filter(
    (s) => s.status === "JEMPUTAN",
  ).length;
  const proxyStaff = activeStaff.filter(
    (s) => s.status === "WAKIL",
  ).length;
  const noInvitationStaff = activeStaff.filter(
    (s) =>
      !s.status ||
      s.status === "TIADA" ||
      s.status === "" ||
      s.status === "TIADA JEMPUTAN",
  ).length;

  const elTotal = document.getElementById("totalStaffCount");
  const elInvited = document.getElementById("invitedStaffCount");
  const elProxy = document.getElementById("proxyStaffCount");
  const elNoInv = document.getElementById("noInvitationStaffCount");
  const elInactive = document.getElementById("inactiveStaffCount");
  const elBulk = document.getElementById("bulkSelectedCount");

  if (elTotal) elTotal.textContent = totalStaff;
  if (elInvited) elInvited.textContent = invitedStaff;
  if (elProxy) elProxy.textContent = proxyStaff;
  if (elNoInv) elNoInv.textContent = noInvitationStaff;
  if (elInactive) elInactive.textContent = inactiveStaff;
  if (elBulk) elBulk.textContent = selectedStaffIds.size;
}

// ============================================
// SEARCH STAFF DATA
// ============================================
function searchStaffData() {
  const elSearch = document.getElementById("searchStaf");
  if (elSearch) {
    staffFilters.search = elSearch.value.toLowerCase();
    applyStaffFilters();
  }
}

// ============================================
// APPLY ALL FILTERS
// ============================================
// keepPage: stay on the current page (clamped to the last page) instead of
// going back to page 1 — used when reloading after an edit.
function applyStaffFilters({ keepPage = false } = {}) {
  filteredStaffData = allStaffData.filter((staff) => {
    // Search filter
    const searchMatch =
      !staffFilters.search ||
      staff.id.toLowerCase().includes(staffFilters.search) ||
      staff.name.toLowerCase().includes(staffFilters.search) ||
      (staff.position &&
        staff.position.toLowerCase().includes(staffFilters.search)) ||
      (staff.location &&
        staff.location.toLowerCase().includes(staffFilters.search)) ||
      (staff.unit && staff.unit.toLowerCase().includes(staffFilters.search));

    // Unit filter
    const unitMatch = !staffFilters.unit || staff.unit === staffFilters.unit;

    // Location filter
    const locationMatch =
      !staffFilters.location || staff.location === staffFilters.location;

    // Invitation filter
    let invitationMatch = true;
    if (staffFilters.invitation === "TIDAK AKTIF") {
      // Berhenti/Pindah: staff marked Tidak Aktif
      invitationMatch = staff.active === false;
    } else if (staffFilters.invitation === "TIADA JEMPUTAN") {
      invitationMatch =
        !staff.status ||
        staff.status === "TIADA" ||
        staff.status === "" ||
        staff.status === "TIADA JEMPUTAN";
    } else if (staffFilters.invitation) {
      invitationMatch = staff.status === staffFilters.invitation;
    }
    // Jemputan / Wakil / Tiada Jemputan list the active staff their stat
    // tiles count; Tidak Aktif staff are listed under Berhenti/Pindah.
    if (staffFilters.invitation && staffFilters.invitation !== "TIDAK AKTIF") {
      invitationMatch = invitationMatch && staff.active !== false;
    }

    return searchMatch && unitMatch && locationMatch && invitationMatch;
  });

  if (staffSortActive) sortFilteredStaff();
  moveInactiveStaffLast();
  if (!keepPage) currentPage = 1;
  updateStaffStats();
  renderPaginatedStaff();
}

// ============================================
// CLEAR ALL FILTERS
// ============================================
function clearStaffFilters() {
  const elSearch = document.getElementById("searchStaf");
  const elUnit = document.getElementById("filterUnit");
  const elLoc = document.getElementById("filterLocation");
  const elInv = document.getElementById("filterInvitation");

  if (elSearch) elSearch.value = "";
  if (elUnit) elUnit.value = "";
  if (elLoc) elLoc.value = "";
  if (elInv) elInv.value = "";

  staffFilters.search = "";
  staffFilters.unit = "";
  staffFilters.location = "";
  staffFilters.invitation = "";

  applyStaffFilters();
}

// ============================================
// QUICK FILTER FROM STATS CARDS
// ============================================
function quickFilterStaff(status) {
  clearStaffFilters();
  if (status) {
    staffFilters.invitation = status;
    const elInv = document.getElementById("filterInvitation");
    if (elInv) elInv.value = status;
    applyStaffFilters();
  }
}

function applyInvitationFilter() {
  const elInv = document.getElementById("filterInvitation");
  if (elInv) {
    staffFilters.invitation = elInv.value;
    applyStaffFilters();
  }
}

function applyUnitFilter() {
  const elUnit = document.getElementById("filterUnit");
  if (elUnit) {
    staffFilters.unit = elUnit.value;
    applyStaffFilters();
  }
}

function applyLocationFilter() {
  const elLoc = document.getElementById("filterLocation");
  if (elLoc) {
    staffFilters.location = elLoc.value;
    applyStaffFilters();
  }
}

// ============================================
// PAGINATION
// ============================================
function renderPaginatedStaff() {
  const totalRecords = filteredStaffData.length;
  const totalPages = Math.ceil(totalRecords / rowsPerPage) || 1;
  // e.g. the last row of the last page was deleted
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, totalRecords);

  currentPageData = filteredStaffData.slice(startIndex, endIndex);

  // Update pagination UI
  const elFrom = document.getElementById("showingFrom");
  const elTo = document.getElementById("showingTo");
  const elTotal = document.getElementById("totalRecords");
  const elCurrent = document.getElementById("currentPage");
  const elTotalPages = document.getElementById("totalPages");
  const elPrev = document.getElementById("prevPageBtn");
  const elNext = document.getElementById("nextPageBtn");

  if (elFrom) elFrom.textContent = totalRecords > 0 ? startIndex + 1 : 0;
  if (elTo) elTo.textContent = endIndex;
  if (elTotal) elTotal.textContent = totalRecords;
  if (elCurrent) elCurrent.textContent = currentPage;
  if (elTotalPages) elTotalPages.textContent = totalPages;

  if (elPrev) elPrev.disabled = currentPage === 1;
  if (elNext) elNext.disabled = currentPage >= totalPages;

  renderStaffTable();
  renderStaffCards();

  const emptyState = document.getElementById("staffEmptyState");
  const tableContainer = document.getElementById("staffTableContainer");
  const cardsContainer = document.getElementById("staffCardsContainer");
  const paginationControls = document.getElementById("paginationControls");

  if (totalRecords === 0) {
    if (emptyState) emptyState.classList.remove("hidden");
    if (tableContainer) tableContainer.classList.add("hidden");
    if (cardsContainer) cardsContainer.classList.add("hidden");
    if (paginationControls) paginationControls.classList.add("hidden");
  } else {
    if (emptyState) emptyState.classList.add("hidden");
    if (tableContainer) tableContainer.classList.remove("hidden");
    if (cardsContainer) cardsContainer.classList.remove("hidden");
    if (paginationControls) paginationControls.classList.remove("hidden");
  }
}

function changeRowsPerPage() {
  const elRows = document.getElementById("rowsPerPage");
  if (elRows) {
    rowsPerPage = parseInt(elRows.value);
    currentPage = 1;
    renderPaginatedStaff();
  }
}

function previousPage() {
  if (currentPage > 1) {
    currentPage--;
    renderPaginatedStaff();
  }
}

function nextPage() {
  const totalPages = Math.ceil(filteredStaffData.length / rowsPerPage);
  if (currentPage < totalPages) {
    currentPage++;
    renderPaginatedStaff();
  }
}

// ============================================
// RENDER STAFF TABLE (DESKTOP)
// ============================================
function renderStaffTable() {
  const tbody = document.getElementById("staffTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  currentPageData.forEach((staff) => {
    const isSelected = selectedStaffIds.has(staff.id);
    const row = document.createElement("tr");
    if (isSelected) row.className = "is-selected";

    row.innerHTML = `
      <td class="center">
        <input type="checkbox" onchange="toggleStaffSelection('${staff.id}')" ${isSelected ? "checked" : ""} aria-label="Pilih ${staff.name}" />
      </td>
      <td class="mono cell-muted">${getStaffIdHtml(staff)}</td>
      <td class="cell-title ${staff.active === false ? "staff-inactive" : ""}"${staff.active === false ? ' title="Staf tidak aktif"' : ""}>${staff.name}</td>
      <td class="cell-muted">${staff.position || "-"}</td>
      <td class="cell-muted">${staff.location || "-"}</td>
      <td class="cell-muted">${staff.unit || "-"}</td>
      <td class="center">${getGenderIcon(staff.jantina)}</td>
      <td class="center">${getInvitationToggle(staff)}</td>
      <td class="center">${getStatusBadge(staff.status)}</td>
      <td class="right">
        <div class="row-actions">
          <button onclick="showEditStaffModal('${staff.id}')" class="btn btn-plain btn-xs btn-icon" title="Edit" aria-label="Edit"><i class="ri-pencil-line"></i></button>
          <button onclick="deleteStaffConfirm('${staff.id}')" class="btn btn-plain is-danger btn-xs btn-icon" title="Padam" aria-label="Padam"><i class="ri-delete-bin-line"></i></button>
        </div>
      </td>
    `;
    tbody.appendChild(row);
  });

  updateSelectAllCheckbox();
}

// ============================================
// RENDER STAFF CARDS (MOBILE)
// ============================================
function renderStaffCards() {
  const container = document.getElementById("staffCardsBody");
  if (!container) return;
  container.innerHTML = "";

  currentPageData.forEach((staff) => {
    const isSelected = selectedStaffIds.has(staff.id);
    const card = document.createElement("div");
    card.className = `item ${isSelected ? "is-selected" : ""}`;
    card.onclick = (e) => {
      if (!e.target.closest("button, input, a")) {
        toggleStaffSelection(staff.id);
      }
    };

    card.innerHTML = `
      <div class="item-head">
        <input type="checkbox" ${isSelected ? "checked" : ""} onclick="event.stopPropagation(); toggleStaffSelection('${staff.id}')" aria-label="Pilih ${staff.name}" />
        <div class="item-main">
          <h4 class="item-title ${staff.active === false ? "staff-inactive" : ""}"${staff.active === false ? ' title="Staf tidak aktif"' : ""}>${getGenderIcon(staff.jantina)} ${staff.name}</h4>
          <div class="item-sub mono">${getStaffIdHtml(staff)}</div>
        </div>
        <div class="item-side">${getStatusBadge(staff.status)}${getInvitationToggle(staff)}</div>
      </div>
      <div class="item-meta">
        <span class="truncate"><i class="ri-briefcase-line"></i>${staff.position || "-"}</span>
        <span class="truncate"><i class="ri-map-pin-line"></i>${staff.location || "-"}</span>
        <span class="truncate"><i class="ri-building-line"></i>${staff.unit || "-"}</span>
      </div>
      <div class="item-actions">
        <button onclick="event.stopPropagation(); showEditStaffModal('${staff.id}')" class="btn btn-secondary btn-xs"><i class="ri-pencil-line"></i>Edit</button>
        <button onclick="event.stopPropagation(); deleteStaffConfirm('${staff.id}')" class="btn btn-soft-red btn-xs"><i class="ri-delete-bin-line"></i>Padam</button>
      </div>
    `;
    container.appendChild(card);
  });
}

// ============================================
// STATUS BADGE HELPER
// ============================================
function getStatusBadge(status) {
  if (status === "JEMPUTAN") {
    return '<span class="badge badge-dot tone-green">JEMPUTAN</span>';
  }
  if (status === "WAKIL") {
    return '<span class="badge badge-dot tone-orange">WAKIL</span>';
  }
  if (
    !status ||
    status === "TIADA" ||
    status === "" ||
    status === "TIADA JEMPUTAN"
  ) {
    return '<span class="badge tone-purple">TIADA JEMPUTAN</span>';
  }
  return '<span class="badge tone-neutral">PILIH...</span>';
}

// ============================================
// QUICK INVITATION TOGGLE (TICK / UNTICK)
// ============================================
// One-click alternative to opening the edit modal: ticked = JEMPUTAN,
// unticked = TIADA.
function getInvitationToggle(staff) {
  const invited = staff.status === "JEMPUTAN";
  const title = invited ? "Buang jemputan" : "Tandakan sebagai jemputan";
  return `<button type="button" title="${title}" aria-label="${title}" aria-pressed="${invited}" onclick="event.stopPropagation(); toggleInvitation('${staff.id}')" class="tick ${invited ? "is-on" : ""}"><i class="ri-check-line"></i></button>`;
}

// Staff ID; a red badge when the staff member is Tidak Aktif.
function getStaffIdHtml(staff) {
  return staff.active === false
    ? `<span class="badge tone-red mono" title="Staf tidak aktif">${staff.id}</span>`
    : staff.id;
}

// Asks before inviting Tidak Aktif staff. Returns true to go ahead.
function confirmInviteInactive(names) {
  if (names.length === 0) return true;
  const list = names.slice(0, 5).map((n) => `• ${n}`).join("\n");
  const more = names.length > 5 ? `\n• ...dan ${names.length - 5} lagi` : "";
  return confirm(
    `AMARAN: ${names.length === 1 ? "Staf ini" : names.length + " staf ini"} berstatus TIDAK AKTIF:\n\n` +
      `${list}${more}\n\nTeruskan jemput?`,
  );
}

async function toggleInvitation(staffId) {
  const staff = allStaffData.find((s) => s.id === staffId);
  if (!staff) return;

  const previous = staff.status;
  const next = previous === "JEMPUTAN" ? "TIADA" : "JEMPUTAN";
  if (next === "JEMPUTAN" && staff.active === false && !confirmInviteInactive([staff.name])) return;

  // Optimistic update: re-render in place so the current page/filter stays put.
  staff.status = next;
  updateStaffStats();
  renderStaffTable();
  renderStaffCards();

  try {
    const response = await fetch("/api/bulk-update-staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [staffId], field: "status", value: next }),
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error);
  } catch (error) {
    staff.status = previous;
    updateStaffStats();
    renderStaffTable();
    renderStaffCards();
    showToast("Gagal kemaskini jemputan: " + error.message, "error");
  }
}

// ============================================
// BULK SELECTION
// ============================================
function toggleStaffSelection(staffId) {
  if (staffId) {
    if (selectedStaffIds.has(staffId)) {
      selectedStaffIds.delete(staffId);
    } else {
      selectedStaffIds.add(staffId);
    }
  }

  const elBar = document.getElementById("bulkActionsBar");
  const elCount = document.getElementById("bulkSelectedCount");
  if (elBar) elBar.classList.toggle("hidden", selectedStaffIds.size === 0);
  if (elCount) elCount.textContent = selectedStaffIds.size;

  updateStaffStats();
  renderStaffTable();
  renderStaffCards();
}

function toggleSelectAll() {
  const isDesktop = window.innerWidth >= 1024;
  const checkbox = document.getElementById(
    isDesktop ? "selectAllStaff" : "selectAllStaffMobile",
  );
  if (!checkbox) return;

  if (checkbox.checked) {
    currentPageData.forEach((s) => selectedStaffIds.add(s.id));
  } else {
    currentPageData.forEach((s) => selectedStaffIds.delete(s.id));
  }

  toggleStaffSelection(); // Refresh UI
}

function updateSelectAllCheckbox() {
  const elDesk = document.getElementById("selectAllStaff");
  const elMob = document.getElementById("selectAllStaffMobile");

  const allInPage =
    currentPageData.length > 0 &&
    currentPageData.every((s) => selectedStaffIds.has(s.id));

  if (elDesk) elDesk.checked = allInPage;
  if (elMob) elMob.checked = allInPage;
}

// Selects every staff matching the current filters, across all pages.
function selectAllFiltered() {
  filteredStaffData.forEach((s) => selectedStaffIds.add(s.id));
  toggleStaffSelection(); // Refresh UI
}

function clearBulkSelection() {
  selectedStaffIds.clear();
  toggleStaffSelection();
}

// ============================================
// BULK ACTIONS
// ============================================
async function bulkUpdateInvitation(status) {
  if (selectedStaffIds.size === 0) return;
  if (status === "JEMPUTAN") {
    const inactive = allStaffData
      .filter((s) => selectedStaffIds.has(s.id) && s.active === false)
      .map((s) => s.name);
    if (!confirmInviteInactive(inactive)) return;
  }
  if (!confirm(`Setkan ${selectedStaffIds.size} staf kepada ${status}?`))
    return;

  try {
    const ids = Array.from(selectedStaffIds);
    const response = await fetch("/api/bulk-update-staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, field: "status", value: status }),
    });

    const data = await response.json();
    if (data.success) {
      showToast(
        `${selectedStaffIds.size} rekod berjaya dikemaskini`,
        "success",
      );
      clearBulkSelection();
      loadStaffData();
    } else {
      throw new Error(data.error);
    }
  } catch (error) {
    showToast("Gagal kemaskini pukal: " + error.message, "error");
  }
}

// Removes the invitation from every JEMPUTAN staff matching the current
// filters (all staff when no filter is set), no selection needed.
async function removeAllInvitations() {
  const ids = filteredStaffData
    .filter((s) => s.status === "JEMPUTAN")
    .map((s) => s.id);

  if (ids.length === 0) {
    showToast("Tiada staf berstatus JEMPUTAN untuk dibuang", "info");
    return;
  }
  if (!confirm(`Buang jemputan bagi ${ids.length} staf?`)) return;

  try {
    const response = await fetch("/api/bulk-update-staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, field: "status", value: "TIADA" }),
    });

    const data = await response.json();
    if (data.success) {
      showToast(`Jemputan dibuang bagi ${ids.length} staf`, "success");
      clearBulkSelection();
      loadStaffData();
    } else {
      throw new Error(data.error);
    }
  } catch (error) {
    showToast("Gagal buang jemputan: " + error.message, "error");
  }
}

async function bulkDeleteStaff() {
  if (selectedStaffIds.size === 0) return;
  if (!confirm(`PADAM ${selectedStaffIds.size} staf secara kekal?`)) return;

  try {
    const ids = Array.from(selectedStaffIds);
    const response = await fetch("/api/bulk-delete-staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });

    const data = await response.json();
    if (data.success) {
      showToast(`${selectedStaffIds.size} rekod berjaya dipadam`, "success");
      clearBulkSelection();
      loadStaffData();
    } else {
      throw new Error(data.error);
    }
  } catch (error) {
    showToast("Gagal padam pukal: " + error.message, "error");
  }
}

// ============================================
// SORTING
// ============================================
function sortStaffTable(column) {
  if (staffSortActive && sortColumn === column) {
    sortDirection = sortDirection === "asc" ? "desc" : "asc";
  } else {
    sortColumn = column;
    sortDirection = "asc";
  }
  staffSortActive = true;
  sortFilteredStaff();
  moveInactiveStaffLast();
  renderPaginatedStaff();
}

// Tidak Aktif staff always go to the bottom of the list, keeping the
// current order within each group (Array.prototype.sort is stable).
function moveInactiveStaffLast() {
  filteredStaffData.sort(
    (a, b) => (a.active === false) - (b.active === false),
  );
}

function sortFilteredStaff() {
  const column = sortColumn;
  filteredStaffData.sort((a, b) => {
    let aVal = a[column] || "";
    let bVal = b[column] || "";
    if (typeof aVal === "string") {
      aVal = aVal.toLowerCase();
      bVal = bVal.toLowerCase();
    }
    if (sortDirection === "asc") return aVal > bVal ? 1 : -1;
    return aVal < bVal ? 1 : -1;
  });
}

// ============================================
// MODAL FUNCTIONS
// ============================================
function showAddStaffModal() {
  const elTitle = document.getElementById("staffModalTitle");
  const elId = document.getElementById("modalStaffId");
  const elName = document.getElementById("modalStaffName");
  const elPos = document.getElementById("modalStaffPosition");
  const elLoc = document.getElementById("modalStaffLocation");
  const elUnit = document.getElementById("modalStaffUnit");
  const elInv = document.getElementById("modalStaffInvitation");
  const elModal = document.getElementById("staffModal");

  if (elTitle) elTitle.textContent = "TAMBAH STAF BARU";
  if (elId) {
    elId.value = "";
    elId.disabled = false;
  }
  if (elName) elName.value = "";
  if (elPos) elPos.value = "";
  if (elLoc) elLoc.value = "";
  if (elUnit) elUnit.value = "";
  if (elInv) elInv.value = "";
  jantinaManuallySet = false;
  setModalJantina("");
  setModalStaffActive(true);
  if (elModal) elModal.classList.remove("hidden");
}

function showEditStaffModal(staffId) {
  const staff = allStaffData.find((s) => s.id === staffId);
  if (!staff) return;

  const elTitle = document.getElementById("staffModalTitle");
  const elId = document.getElementById("modalStaffId");
  const elName = document.getElementById("modalStaffName");
  const elPos = document.getElementById("modalStaffPosition");
  const elLoc = document.getElementById("modalStaffLocation");
  const elUnit = document.getElementById("modalStaffUnit");
  const elInv = document.getElementById("modalStaffInvitation");
  const elModal = document.getElementById("staffModal");

  if (elTitle) elTitle.textContent = "KEMASKINI DATA STAF";
  if (elId) {
    elId.value = staff.id;
    elId.disabled = true;
  }
  if (elName) elName.value = staff.name;
  if (elPos) elPos.value = staff.position || "";
  if (elLoc) elLoc.value = staff.location || "";
  if (elUnit) elUnit.value = staff.unit || "";
  if (elInv) elInv.value = staff.status || "";
  jantinaManuallySet = true;
  setModalJantina(staff.jantina || "");
  setModalStaffActive(staff.active !== false);
  if (elModal) elModal.classList.remove("hidden");
}

function closeStaffModal() {
  const elModal = document.getElementById("staffModal");
  if (elModal) elModal.classList.add("hidden");
}

// ============================================
// AKTIF / TIDAK AKTIF TOGGLE (MODAL)
// ============================================
function setModalStaffActive(active) {
  const elHidden = document.getElementById("modalStaffActive");
  const elYes = document.getElementById("staffActiveBtnYes");
  const elNo = document.getElementById("staffActiveBtnNo");
  if (elHidden) elHidden.value = active ? "1" : "0";
  if (elYes) elYes.classList.toggle("is-active-yes", active);
  if (elNo) elNo.classList.toggle("is-active-no", !active);
}

// ============================================
// JANTINA TOGGLE (MODAL)
// ============================================
// Called from the Lelaki/Perempuan buttons — a user click always counts as
// a manual override so auto-detection stops touching the field.
function selectModalJantina(value) {
  jantinaManuallySet = true;
  setModalJantina(value);
}

function setModalJantina(value) {
  const elHidden = document.getElementById("modalStaffJantina");
  const elBtnL = document.getElementById("jantinaBtnL");
  const elBtnP = document.getElementById("jantinaBtnP");

  if (elHidden) elHidden.value = value;

  if (elBtnL) elBtnL.classList.toggle("is-male", value === "L");
  if (elBtnP) elBtnP.classList.toggle("is-female", value === "P");
}

// Auto-suggests jantina from the name (BIN/BINTI) while the user is typing
// in the Add modal, unless they've already picked one manually.
function autoDetectModalJantina() {
  if (jantinaManuallySet) return;
  const elName = document.getElementById("modalStaffName");
  if (!elName) return;
  const detected = detectGenderFromName(elName.value);
  if (detected) setModalJantina(detected);
}

async function saveStaffData() {
  const id = document.getElementById("modalStaffId").value.trim();
  const name = document.getElementById("modalStaffName").value.trim();
  const position = document.getElementById("modalStaffPosition").value.trim();
  const location = document.getElementById("modalStaffLocation").value.trim();
  const unit = document.getElementById("modalStaffUnit").value.trim();
  const status = document.getElementById("modalStaffInvitation").value;
  const jantina = document.getElementById("modalStaffJantina").value;
  const active = document.getElementById("modalStaffActive").value !== "0";
  const isEdit = document.getElementById("modalStaffId").disabled;

  if (!id || !name) {
    showToast("ID dan Nama adalah wajib", "warning");
    return;
  }

  if (status === "JEMPUTAN" && !active && !confirmInviteInactive([name])) return;

  setSheetSaving("staffSaveIndicator", true); // defined in setup.html

  try {
    const endpoint = isEdit ? "/api/update-staff" : "/api/add-staff";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name,
        position,
        location,
        unit,
        status,
        jantina,
        active,
      }),
    });

    const data = await response.json();
    if (data.success) {
      showToast(
        isEdit ? "Data berjaya dikemaskini" : "Borang berjaya disimpan",
        "success",
      );
      closeStaffModal();
      loadStaffData();
    } else {
      throw new Error(data.error);
    }
  } catch (error) {
    showToast("Gagal simpan data: " + error.message, "error");
  } finally {
    setSheetSaving("staffSaveIndicator", false);
  }
}

async function deleteStaffConfirm(staffId) {
  const staff = allStaffData.find((s) => s.id === staffId);
  if (!staff) return;

  if (
    !confirm(
      `Padam staf "${staff.name}" (${staffId})?\nTindakan ini tidak boleh dibatalkan!`,
    )
  )
    return;

  try {
    const response = await fetch("/api/delete-staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: staffId }),
    });

    const data = await response.json();
    if (data.success) {
      showToast("Rekod berjaya dipadam", "success");
      loadStaffData();
    } else {
      throw new Error(data.error);
    }
  } catch (error) {
    showToast("Gagal padam rekod: " + error.message, "error");
  }
}

// ============================================
// EXCEL EXPORT (ExcelJS)
// ============================================
// ExcelJS 4.4.0 (MIT) is only fetched the first time Excel is pressed.
const EXCELJS_URL = "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js";
let excelJsLoading = null;

function loadExcelJs() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (!excelJsLoading) {
    excelJsLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = EXCELJS_URL;
      script.async = true;
      script.onload = () =>
        window.ExcelJS ? resolve(window.ExcelJS) : reject(new Error("pustaka Excel tidak lengkap"));
      script.onerror = () => reject(new Error("pustaka Excel gagal dimuatkan"));
      document.head.appendChild(script);
    }).catch((err) => {
      excelJsLoading = null; // allow a retry
      throw err;
    });
  }
  return excelJsLoading;
}

function invitationLabel(status) {
  if (status === "JEMPUTAN" || status === "WAKIL") return status;
  return "TIADA JEMPUTAN";
}

function malaysiaNow() {
  const now = new Date();
  return {
    iso: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(now),
    display: now.toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" }),
  };
}

// Describes the filters/search behind the exported list, for the sheet header.
function describeStaffFilters() {
  const parts = [];
  if (staffFilters.search) parts.push(`carian "${staffFilters.search}"`);
  if (staffFilters.unit) parts.push(`unit ${staffFilters.unit}`);
  if (staffFilters.location) parts.push(`lokasi ${staffFilters.location}`);
  if (staffFilters.invitation) {
    parts.push(staffFilters.invitation === "TIDAK AKTIF" ? "BERHENTI/PINDAH" : `status ${staffFilters.invitation}`);
  }
  return parts.length ? `Tapisan: ${parts.join(", ")}` : "Tapisan: semua staf";
}

// Downloads the staff list as .xlsx: every row matching the current filters
// and search (all pages, not just the one on screen), in the on-screen order.
async function downloadStaffExcel(btn) {
  if (filteredStaffData.length === 0) {
    showToast("Tiada staf untuk dimuat turun", "warning");
    return;
  }
  const original = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line spin"></i><span>Excel</span>';
  }
  try {
    const ExcelJS = await loadExcelJs();
    const rows = filteredStaffData;
    const active = rows.filter((s) => s.active !== false).length;
    const when = malaysiaNow();
    // allEvents / activeEventId live in setup.html's inline script.
    const event =
      typeof allEvents !== "undefined" && typeof activeEventId !== "undefined"
        ? allEvents.find((e) => e.id === activeEventId)
        : null;

    const wb = new ExcelJS.Workbook();
    wb.creator = "E-HADIR";
    wb.created = new Date();
    const ws = wb.addWorksheet("Senarai Staf", {
      views: [{ state: "frozen", ySplit: 5 }],
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    const columns = [
      { header: "BIL.", key: "bil", width: 6 },
      { header: "ID STAF", key: "id", width: 12 },
      { header: "NAMA", key: "name", width: 40 },
      { header: "JAWATAN", key: "position", width: 42 },
      { header: "LOKASI", key: "location", width: 30 },
      { header: "UNIT", key: "unit", width: 18 },
      { header: "JANTINA", key: "jantina", width: 12 },
      { header: "STATUS JEMPUTAN", key: "invite", width: 18 },
      { header: "STATUS STAF", key: "active", width: 14 },
    ];
    ws.columns = columns.map(({ key, width }) => ({ key, width }));
    const lastCol = columns.length;

    // Rows 1-4: title and context; row 5: column headers.
    const info = [
      ["SENARAI STAF", { bold: true, size: 14 }],
      [event ? `Jemputan untuk event aktif: ${event.title || "-"}${event.date ? " (" + event.date + ")" : ""}` : "Tiada event aktif", { size: 10 }],
      [`${describeStaffFilters()} · ${rows.length} staf (${active} aktif, ${rows.length - active} tidak aktif)`, { size: 10 }],
      [`Dijana: ${when.display}`, { size: 10, italic: true, color: { argb: "FF555555" } }],
    ];
    info.forEach(([text, font], i) => {
      const row = ws.getRow(i + 1);
      row.getCell(1).value = text;
      row.getCell(1).font = font;
      ws.mergeCells(i + 1, 1, i + 1, lastCol);
    });

    const thin = { style: "thin", color: { argb: "FF000000" } };
    const border = { top: thin, left: thin, bottom: thin, right: thin };
    const head = ws.getRow(5);
    columns.forEach((c, i) => {
      const cell = head.getCell(i + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
      cell.alignment = { vertical: "middle", horizontal: i === 0 ? "center" : "left" };
      cell.border = border;
    });
    head.height = 20;

    rows.forEach((s, i) => {
      const row = ws.addRow({
        bil: i + 1,
        id: String(s.id), // text, so IDs keep any leading zeros
        name: s.name || "",
        position: s.position || "",
        location: s.location || "",
        unit: s.unit || "",
        jantina: s.jantina === "L" ? "Lelaki" : s.jantina === "P" ? "Perempuan" : "",
        invite: invitationLabel(s.status),
        active: s.active === false ? "Tidak Aktif" : "Aktif",
      });
      row.getCell("id").numFmt = "@";
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = border;
        cell.alignment = { vertical: "middle", wrapText: true };
      });
      row.getCell("bil").alignment = { vertical: "middle", horizontal: "center" };
      if (s.active === false) {
        // Same as on screen: inactive staff muted and italic
        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.font = { italic: true, color: { argb: "FF808080" } };
        });
      }
    });
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5 + rows.length, column: lastCol } };

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Senarai_Staf_${when.iso}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`${rows.length} staf dimuat turun sebagai Excel`, "success");
  } catch (error) {
    console.error("Excel export error:", error);
    showToast("Gagal menjana Excel: " + error.message, "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }
}

// ============================================
// TOAST NOTIFICATION
// ============================================
function showToast(message, type = "info") {
  const icons = {
    success: "ri-checkbox-circle-fill text-green",
    error: "ri-error-warning-fill text-red",
    warning: "ri-alert-fill text-orange",
    info: "ri-information-fill text-blue",
  };

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.innerHTML = `
    <i class="${icons[type] || icons.info}"></i>
    <p></p>
    <button type="button" class="btn btn-plain btn-xs btn-icon" aria-label="Tutup"><i class="ri-close-line"></i></button>
  `;
  toast.querySelector("p").textContent = message;
  toast.querySelector("button").onclick = () => toast.remove();

  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("show"));

  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 250);
  }, 5000);
}
