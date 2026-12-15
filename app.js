const STORAGE_KEY = "write_attendance_v2_data";
let deferredInstallPrompt = null;

const DEFAULT_STATE = {
    auth: {
        institutionName: "",
        pin: null
    },
    classes: [],
    activeClassId: null,
    activeSubjectId: null
};

let state = loadState();

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        const parsed = JSON.parse(raw);
        return {
            auth: {
                institutionName: parsed?.auth?.institutionName || "",
                pin: parsed?.auth?.pin || null
            },
            classes: Array.isArray(parsed?.classes) ? parsed.classes : [],
            activeClassId: parsed?.activeClassId || null,
            activeSubjectId: parsed?.activeSubjectId || null
        };
    } catch (err) {
        console.error("Failed to read localStorage:", err);
        return structuredClone(DEFAULT_STATE);
    }
}

function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
        toast.classList.add("hidden");
    }, 2800);
}

function isFourDigitPin(val) {
    return /^\d{4}$/.test(String(val || "").trim());
}

// Live Date & Time Clock
function updateClock() {
    const now = new Date();
    const dateEl = document.getElementById("live-date");
    const timeEl = document.getElementById("live-time");
    if (dateEl) {
        dateEl.textContent = now.toLocaleDateString(undefined, {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric"
        });
    }
    if (timeEl) {
        timeEl.textContent = now.toLocaleTimeString(undefined, {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });
    }
}

function updateNetworkStatusBadge() {
    const badge = document.getElementById("offline-status");
    if (!badge) return;
    if (navigator.onLine) {
        badge.textContent = "● Offline Ready (Online)";
    } else {
        badge.textContent = "● Offline Mode Active";
    }
}

function setDefaultSessionDateTime() {
    const now = new Date();
    const dateInput = document.getElementById("att-session-date");
    const timeInput = document.getElementById("att-session-time");
    if (dateInput && !dateInput.value) {
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        dateInput.value = `${yyyy}-${mm}-${dd}`;
    }
    if (timeInput && !timeInput.value) {
        const hh = String(now.getHours()).padStart(2, "0");
        const min = String(now.getMinutes()).padStart(2, "0");
        timeInput.value = `${hh}:${min}`;
    }
}

// Auth Flow
function renderAuthScreen() {
    document.getElementById("auth-section").classList.remove("hidden");
    document.getElementById("dashboard-section").classList.add("hidden");
    document.getElementById("logout-btn").classList.add("hidden");

    const setupForm = document.getElementById("setup-form");
    const loginForm = document.getElementById("login-form");
    const tag = document.getElementById("auth-mode-tag");
    const heading = document.getElementById("auth-heading");
    const desc = document.getElementById("auth-description");

    if (!state.auth.pin) {
        tag.textContent = "FIRST-TIME SECURITY SETUP";
        heading.textContent = "Set Your 4-Digit Access PIN";
        desc.textContent =
            "Create your institution name/ID and set a 4-digit numeric PIN. Everything stays safely on this device.";
        setupForm.classList.remove("hidden");
        loginForm.classList.add("hidden");
    } else {
        tag.textContent = "INSTITUTION LOCKED";
        heading.textContent = "Enter 4-Digit PIN";
        desc.textContent = "Enter your 4-digit numeric password to access classes, subjects, and attendance.";
        document.getElementById("saved-inst-display").textContent = state.auth.institutionName || "Institution";
        document.getElementById("login-pin").value = "";
        document.getElementById("login-error").textContent = "";
        setupForm.classList.add("hidden");
        loginForm.classList.remove("hidden");
    }
}

function handlePinSetup(event) {
    event.preventDefault();
    const instName = document.getElementById("setup-inst-id").value.trim();
    const pin = document.getElementById("setup-pin").value.trim();
    const confirmPin = document.getElementById("confirm-pin").value.trim();
    const errEl = document.getElementById("setup-error");

    if (!instName) {
        errEl.textContent = "Please enter an Institution ID or Name.";
        return;
    }
    if (!isFourDigitPin(pin)) {
        errEl.textContent = "PIN must be exact 4 numeric digits (0–9).";
        return;
    }
    if (pin !== confirmPin) {
        errEl.textContent = "Both 4-digit PIN entries must match.";
        return;
    }

    errEl.textContent = "";
    state.auth.institutionName = instName;
    state.auth.pin = pin;
    saveState();
    showToast("4-Digit PIN saved for this device!");
    enterDashboard();
}

function handlePinLogin(event) {
    event.preventDefault();
    const enteredPin = document.getElementById("login-pin").value.trim();
    const errEl = document.getElementById("login-error");

    if (!isFourDigitPin(enteredPin)) {
        errEl.textContent = "Enter a valid 4-digit number.";
        return;
    }
    if (enteredPin !== state.auth.pin) {
        errEl.textContent = "Incorrect 4-digit PIN. Try again.";
        return;
    }

    errEl.textContent = "";
    enterDashboard();
}

function logout() {
    renderAuthScreen();
    showToast("Workspace locked.");
}

// Reset 4-Digit PIN Modal
function openResetPinModal() {
    document.getElementById("reset-inst-verify").value = "";
    document.getElementById("reset-new-pin").value = "";
    document.getElementById("reset-pin-error").textContent = "";
    document.getElementById("reset-pin-modal").classList.remove("hidden");
}

function closeResetPinModal() {
    document.getElementById("reset-pin-modal").classList.add("hidden");
}

function handleResetPinConfirm(event) {
    event.preventDefault();
    const verifyInst = document.getElementById("reset-inst-verify").value.trim();
    const newPin = document.getElementById("reset-new-pin").value.trim();
    const errEl = document.getElementById("reset-pin-error");

    if (verifyInst.toLowerCase() !== state.auth.institutionName.toLowerCase()) {
        errEl.textContent = "Institution ID does not match stored record.";
        return;
    }
    if (!isFourDigitPin(newPin)) {
        errEl.textContent = "New PIN must be exact 4 digits.";
        return;
    }

    state.auth.pin = newPin;
    saveState();
    closeResetPinModal();
    renderAuthScreen();
    showToast("4-Digit PIN reset successfully!");
}

// Dashboard & Navigation
function enterDashboard() {
    document.getElementById("auth-section").classList.add("hidden");
    document.getElementById("dashboard-section").classList.remove("hidden");
    document.getElementById("logout-btn").classList.remove("hidden");

    ensureValidActiveSelection();
    setDefaultSessionDateTime();
    renderLogoCanvas();
    renderAllDashboard();
}

function switchTab(tabId) {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === tabId);
    });

    if (tabId === "shortlist-tab") {
        renderShortlist();
    } else if (tabId === "settings-tab") {
        renderLogoCanvas();
    }
}

function getActiveClass() {
    return state.classes.find((c) => c.id === state.activeClassId) || null;
}

function getActiveSubject() {
    const cls = getActiveClass();
    if (!cls) return null;
    return cls.subjects.find((s) => s.id === state.activeSubjectId) || null;
}

function ensureValidActiveSelection() {
    if (state.classes.length === 0) {
        state.activeClassId = null;
        state.activeSubjectId = null;
        return;
    }
    let cls = getActiveClass();
    if (!cls) {
        cls = state.classes[0];
        state.activeClassId = cls.id;
    }
    let subj = cls.subjects.find((s) => s.id === state.activeSubjectId);
    if (!subj && cls.subjects.length > 0) {
        subj = cls.subjects[0];
        state.activeSubjectId = subj.id;
    } else if (!subj) {
        state.activeSubjectId = null;
    }
}

// Classes & Subjects CRUD
function handleCreateClass(event) {
    event.preventDefault();
    const nameInput = document.getElementById("new-class-name");
    const sectionInput = document.getElementById("new-class-section");
    const name = nameInput.value.trim();
    const section = sectionInput.value.trim();

    if (!name) return;

    const newClass = {
        id: "cls_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        name,
        section,
        subjects: []
    };

    state.classes.push(newClass);
    state.activeClassId = newClass.id;
    state.activeSubjectId = null;
    saveState();

    nameInput.value = "";
    sectionInput.value = "";
    renderAllDashboard();
    showToast(`Class "${name}" created.`);
}

function handleCreateSubject(event) {
    event.preventDefault();
    const classId = document.getElementById("subject-class-select").value;
    const nameInput = document.getElementById("new-subject-name");
    const codeInput = document.getElementById("new-subject-code");

    const cls = state.classes.find((c) => c.id === classId);
    if (!cls) {
        showToast("Please create or select a class first.");
        return;
    }

    const subjName = nameInput.value.trim();
    const subjCode = codeInput.value.trim();
    if (!subjName) return;

    const newSubject = {
        id: "sub_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        name: subjName,
        code: subjCode,
        students: [],
        sessions: []
    };

    cls.subjects.push(newSubject);
    state.activeClassId = cls.id;
    state.activeSubjectId = newSubject.id;
    saveState();

    nameInput.value = "";
    codeInput.value = "";
    renderAllDashboard();
    showToast(`Subject "${subjName}" added to ${cls.name}.`);
}

function selectClassAndSubject(classId, subjectId = null) {
    state.activeClassId = classId;
    const cls = getActiveClass();
    if (!cls) {
        state.activeSubjectId = null;
    } else if (subjectId && cls.subjects.some((s) => s.id === subjectId)) {
        state.activeSubjectId = subjectId;
    } else if (cls.subjects.length > 0) {
        state.activeSubjectId = cls.subjects[0].id;
    } else {
        state.activeSubjectId = null;
    }
    saveState();
    renderAllDashboard();
}

function handleClassSelectionChange(classId) {
    selectClassAndSubject(classId, null);
}

function handleSubjectSelectionChange(subjectId) {
    const cls = getActiveClass();
    if (!cls) return;
    state.activeSubjectId = subjectId || null;
    saveState();
    renderAllDashboard();
}

function deleteClass(classId, event) {
    event.stopPropagation();
    const cls = state.classes.find((c) => c.id === classId);
    if (!cls) return;
    if (!confirm(`Delete class "${cls.name}" and all its subjects & attendance records?`)) return;

    state.classes = state.classes.filter((c) => c.id !== classId);
    if (state.activeClassId === classId) {
        state.activeClassId = null;
        state.activeSubjectId = null;
    }
    ensureValidActiveSelection();
    saveState();
    renderAllDashboard();
    showToast("Class deleted.");
}

// Students & Attendance
function handleAddStudent(event) {
    event.preventDefault();
    const subj = getActiveSubject();
    if (!subj) return;

    const idInput = document.getElementById("std-id");
    const nameInput = document.getElementById("std-name");
    const phoneInput = document.getElementById("std-phone");

    const studentId = idInput.value.trim();
    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();

    if (!studentId || !name || !phone) return;

    const duplicate = subj.students.some(
        (st) => st.studentId.toLowerCase() === studentId.toLowerCase()
    );
    if (duplicate) {
        showToast(`Student ID "${studentId}" already exists in ${subj.name}.`);
        return;
    }

    subj.students.push({
        uid: "stu_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        studentId,
        name,
        phone,
        attended: 0,
        totalClasses: 0
    });

    saveState();
    idInput.value = "";
    nameInput.value = "";
    phoneInput.value = "";
    renderAllDashboard();
    showToast(`${name} added to ${subj.name}.`);
}

function removeStudent(studentUid) {
    const subj = getActiveSubject();
    if (!subj) return;
    subj.students = subj.students.filter((st) => st.uid !== studentUid);
    saveState();
    renderAllDashboard();
    showToast("Student removed.");
}

function setAllCheckboxes(checked) {
    document.querySelectorAll(".att-checkbox").forEach((cb) => {
        cb.checked = checked;
    });
}

function saveAttendanceSession() {
    const subj = getActiveSubject();
    const cls = getActiveClass();
    if (!subj || !cls) return;

    if (subj.students.length === 0) {
        showToast("Add at least one student before saving attendance.");
        return;
    }

    const sessionDate = document.getElementById("att-session-date").value || new Date().toISOString().slice(0, 10);
    const sessionTime =
        document.getElementById("att-session-time").value ||
        new Date().toTimeString().slice(0, 5);

    let presentCount = 0;
    const records = [];

    subj.students.forEach((student) => {
        const cb = document.querySelector(`.att-checkbox[data-uid="${student.uid}"]`);
        const isPresent = cb ? cb.checked : true;
        student.totalClasses += 1;
        if (isPresent) {
            student.attended += 1;
            presentCount += 1;
        }
        records.push({
            uid: student.uid,
            studentId: student.studentId,
            name: student.name,
            status: isPresent ? "Present" : "Absent"
        });
    });

    subj.sessions.unshift({
        id: "ses_" + Date.now(),
        date: sessionDate,
        time: sessionTime,
        presentCount,
        totalCount: subj.students.length,
        records
    });

    saveState();
    renderAllDashboard();
    showToast(`Attendance saved (${presentCount}/${subj.students.length} present) on ${sessionDate} at ${sessionTime}.`);
}

// Below 75% Shortlist Logic
function collectDefaulters(scope) {
    const activeCls = getActiveClass();
    const activeSubj = getActiveSubject();
    const results = [];

    state.classes.forEach((cls) => {
        if (scope === "current-class" && (!activeCls || cls.id !== activeCls.id)) return;

        cls.subjects.forEach((subj) => {
            if (scope === "current-subject") {
                if (!activeCls || !activeSubj || cls.id !== activeCls.id || subj.id !== activeSubj.id) {
                    return;
                }
            }

            subj.students.forEach((st) => {
                if (st.totalClasses > 0) {
                    const pct = (st.attended / st.totalClasses) * 100;
                    if (pct < 75) {
                        results.push({
                            className: cls.section ? `${cls.name} (${cls.section})` : cls.name,
                            subjectName: subj.code ? `${subj.name} [${subj.code}]` : subj.name,
                            studentId: st.studentId,
                            name: st.name,
                            phone: st.phone,
                            attended: st.attended,
                            totalClasses: st.totalClasses,
                            percentage: Number(pct.toFixed(1))
                        });
                    }
                }
            });
        });
    });

    return results.sort((a, b) => a.percentage - b.percentage);
}

function renderShortlist() {
    const scope = document.getElementById("shortlist-scope")?.value || "current-subject";
    const container = document.getElementById("shortlist-container");
    const defaulters = collectDefaulters(scope);

    if (defaulters.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>No Students Below 75%</h3>
                <p class="muted-text">All recorded students in this view are at or above 75% attendance.</p>
            </div>
        `;
        return;
    }

    const rowsHtml = defaulters
        .map(
            (item) => `
            <tr>
                <td><strong>${escapeHtml(item.studentId)}</strong></td>
                <td>${escapeHtml(item.name)}</td>
                <td>${escapeHtml(item.phone)}</td>
                <td>${escapeHtml(item.className)}</td>
                <td>${escapeHtml(item.subjectName)}</td>
                <td>${item.attended} / ${item.totalClasses}</td>
                <td><span class="pct-pill pct-low">${item.percentage.toFixed(1)}%</span></td>
            </tr>
        `
        )
        .join("");

    container.innerHTML = `
        <div class="table-responsive">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Student ID</th>
                        <th>Student Name</th>
                        <th>Phone Number</th>
                        <th>Class</th>
                        <th>Subject</th>
                        <th>Classes</th>
                        <th>Attendance %</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;
}

function exportShortlistCSV() {
    const scope = document.getElementById("shortlist-scope")?.value || "current-subject";
    const defaulters = collectDefaulters(scope);

    if (defaulters.length === 0) {
        showToast("No below-75% students to export.");
        return;
    }

    const headers = ["Student ID", "Student Name", "Phone Number", "Class", "Subject", "Attended", "Total Classes", "Percentage"];
    const csvRows = [
        headers.join(","),
        ...defaulters.map((d) =>
            [
                d.studentId,
                d.name,
                d.phone,
                d.className,
                d.subjectName,
                d.attended,
                d.totalClasses,
                `${d.percentage}%`
            ]
                .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
                .join(",")
        )
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Write-Attendance-Below-75-Shortlist-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Shortlist CSV downloaded.");
}

// PIN Change & Device Backup/Restore
function handleChangePin(event) {
    event.preventDefault();
    const currentPin = document.getElementById("current-pin-input").value.trim();
    const newPin = document.getElementById("new-pin-input").value.trim();
    const msgEl = document.getElementById("change-pin-msg");

    if (currentPin !== state.auth.pin) {
        msgEl.style.color = "var(--danger)";
        msgEl.textContent = "Current 4-digit PIN is incorrect.";
        return;
    }
    if (!isFourDigitPin(newPin)) {
        msgEl.style.color = "var(--danger)";
        msgEl.textContent = "New PIN must be exact 4 digits.";
        return;
    }

    state.auth.pin = newPin;
    saveState();
    document.getElementById("current-pin-input").value = "";
    document.getElementById("new-pin-input").value = "";
    msgEl.style.color = "var(--success)";
    msgEl.textContent = "4-digit PIN updated successfully.";
    showToast("4-Digit PIN changed.");
}

function exportFullBackup() {
    const dataStr = JSON.stringify(state, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `write-attendance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Device JSON backup exported.");
}

function importFullBackup(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const imported = JSON.parse(e.target.result);
            if (!imported || !Array.isArray(imported.classes) || !imported.auth) {
                throw new Error("Invalid backup structure");
            }
            state = {
                auth: {
                    institutionName: imported.auth.institutionName || state.auth.institutionName,
                    pin: isFourDigitPin(imported.auth.pin) ? imported.auth.pin : state.auth.pin
                },
                classes: imported.classes,
                activeClassId: imported.activeClassId || null,
                activeSubjectId: imported.activeSubjectId || null
            };
            ensureValidActiveSelection();
            saveState();
            renderAllDashboard();
            showToast("Backup restored to device storage!");
        } catch (err) {
            showToast("Invalid backup file.");
        }
        event.target.value = "";
    };
    reader.readAsText(file);
}

function clearAllDeviceData() {
    if (!confirm("This will erase your 4-digit PIN, all classes, subjects, students, and attendance history from this device. Continue?")) {
        return;
    }
    localStorage.removeItem(STORAGE_KEY);
    state = structuredClone(DEFAULT_STATE);
    renderAuthScreen();
    showToast("All local device data cleared.");
}

// App Logo Canvas Render & PNG Download
function renderLogoCanvas() {
    const canvas = document.getElementById("logo-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const size = canvas.width;

    ctx.clearRect(0, 0, size, size);

    // Black rounded square base
    ctx.fillStyle = "#141414";
    roundRect(ctx, 0, 0, size, size, 104);
    ctx.fill();

    // Maroon inner border
    ctx.strokeStyle = "#6B1424";
    ctx.lineWidth = 20;
    roundRect(ctx, 36, 36, size - 72, size - 72, 78);
    ctx.stroke();

    // Warm White register bars
    ctx.fillStyle = "#FAF6F0";
    roundRect(ctx, 124, 156, 264, 36, 12);
    ctx.fill();
    roundRect(ctx, 124, 234, 196, 36, 12);
    ctx.fill();
    roundRect(ctx, 124, 312, 146, 36, 12);
    ctx.fill();

    // Maroon badge circle
    ctx.fillStyle = "#6B1424";
    ctx.beginPath();
    ctx.arc(366, 342, 68, 0, Math.PI * 2);
    ctx.fill();

    // Warm White checkmark
    ctx.strokeStyle = "#FAF6F0";
    ctx.lineWidth = 15;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(337, 342);
    ctx.lineTo(357, 362);
    ctx.lineTo(397, 320);
    ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function downloadLogoPNG() {
    renderLogoCanvas();
    const canvas = document.getElementById("logo-canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "write-attendance-logo-512.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("Write Attendance logo PNG downloaded!");
}

// PWA Install Prompt
window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById("install-pwa-btn");
    if (installBtn) installBtn.classList.remove("hidden");
});

function installPWA() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(() => {
        deferredInstallPrompt = null;
        const installBtn = document.getElementById("install-pwa-btn");
        if (installBtn) installBtn.classList.add("hidden");
    });
}

// Rendering Helpers
function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function renderAllDashboard() {
    const cls = getActiveClass();
    const subj = getActiveSubject();

    document.getElementById("dash-inst-name").textContent = state.auth.institutionName || "Institution";
    document.getElementById("dash-active-class").textContent = cls
        ? `${cls.name}${cls.section ? ` (${cls.section})` : ""}`
        : "No Class Created";
    document.getElementById("dash-active-subject").textContent = subj
        ? `${subj.name}${subj.code ? ` [${subj.code}]` : ""}`
        : "No Subject Selected";

    const allDefaulters = collectDefaulters("all-classes");
    document.getElementById("dash-defaulter-count").textContent = `${allDefaulters.length} Student(s)`;

    renderClassDropdowns();
    renderClassesDirectory();
    renderAttendanceTab();
    renderShortlist();
}

function renderClassDropdowns() {
    const subjClassSelect = document.getElementById("subject-class-select");
    const attClassSelect = document.getElementById("att-class-select");
    const attSubjSelect = document.getElementById("att-subject-select");

    const classOptions = state.classes
        .map(
            (c) =>
                `<option value="${c.id}" ${c.id === state.activeClassId ? "selected" : ""}>${escapeHtml(
                    c.name
                )}${c.section ? ` (${escapeHtml(c.section)})` : ""}</option>`
        )
        .join("");

    subjClassSelect.innerHTML = `<option value="">-- Select a Class --</option>${classOptions}`;
    attClassSelect.innerHTML = state.classes.length
        ? classOptions
        : `<option value="">No Classes Available</option>`;

    const activeCls = getActiveClass();
    if (activeCls && activeCls.subjects.length > 0) {
        attSubjSelect.innerHTML = activeCls.subjects
            .map(
                (s) =>
                    `<option value="${s.id}" ${s.id === state.activeSubjectId ? "selected" : ""}>${escapeHtml(
                        s.name
                    )}${s.code ? ` (${escapeHtml(s.code)})` : ""}</option>`
            )
            .join("");
    } else {
        attSubjSelect.innerHTML = `<option value="">No Subjects in Class</option>`;
    }
}

function renderClassesDirectory() {
    const dir = document.getElementById("classes-directory");
    if (state.classes.length === 0) {
        dir.innerHTML = `<p class="muted-text small-text">No classes added yet. Use the form above to create your first class or batch.</p>`;
        return;
    }

    dir.innerHTML = state.classes
        .map((cls) => {
            const subjectsHtml =
                cls.subjects.length === 0
                    ? `<p class="subject-item-meta">No subjects added yet.</p>`
                    : cls.subjects
                          .map((subj) => {
                              const isActive = subj.id === state.activeSubjectId && cls.id === state.activeClassId;
                              return `
                                <div class="subject-item-card ${isActive ? "active-subject" : ""}" onclick="selectClassAndSubject('${cls.id}', '${subj.id}'); switchTab('attendance-tab');">
                                    <div>
                                        <div class="subject-item-name">${escapeHtml(subj.name)} ${
                                  subj.code ? `<span class="subject-item-meta">(${escapeHtml(subj.code)})</span>` : ""
                              }</div>
                                        <div class="subject-item-meta">${subj.students.length} students • ${subj.sessions.length} sessions</div>
                                    </div>
                                    <span class="badge-maroon">${isActive ? "Selected" : "Open"}</span>
                                </div>
                              `;
                          })
                          .join("");

            return `
                <div class="class-box">
                    <div class="class-box-top">
                        <div>
                            <h4 class="class-box-title">${escapeHtml(cls.name)}</h4>
                            <div class="class-box-sub">${cls.section ? escapeHtml(cls.section) : "General Batch"} • ${cls.subjects.length} subject(s)</div>
                        </div>
                        <button type="button" class="btn btn-danger-outline btn-sm" onclick="deleteClass('${cls.id}', event)">Delete</button>
                    </div>
                    <div class="subject-chip-list">${subjectsHtml}</div>
                </div>
            `;
        })
        .join("");
}

function renderAttendanceTab() {
    const cls = getActiveClass();
    const subj = getActiveSubject();
    const warningBox = document.getElementById("no-subject-warning");
    const workspaceBox = document.getElementById("subject-workspace");

    if (!cls || !subj) {
        warningBox.classList.remove("hidden");
        workspaceBox.classList.add("hidden");
        return;
    }

    warningBox.classList.add("hidden");
    workspaceBox.classList.remove("hidden");

    document.getElementById("workspace-subject-title").textContent = `${subj.name} — ${cls.name}`;
    document.getElementById("register-meta-info").textContent = `${subj.students.length} student(s) enrolled • ${subj.sessions.length} session(s) recorded`;

    const tbody = document.getElementById("attendance-table-body");
    if (subj.students.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="muted-text" style="text-align:center; padding: 24px;">
                    No students in this subject yet. Add a student above to begin marking attendance.
                </td>
            </tr>
        `;
    } else {
        tbody.innerHTML = subj.students
            .map((st) => {
                const pct = st.totalClasses > 0 ? (st.attended / st.totalClasses) * 100 : 100;
                const isLow = st.totalClasses > 0 && pct < 75;
                return `
                    <tr>
                        <td><strong>${escapeHtml(st.studentId)}</strong></td>
                        <td>
                            <div><strong>${escapeHtml(st.name)}</strong></div>
                            <div class="subject-item-meta">${escapeHtml(st.phone)}</div>
                        </td>
                        <td><strong>${st.attended}</strong> / ${st.totalClasses}</td>
                        <td>
                            <span class="pct-pill ${isLow ? "pct-low" : "pct-safe"}">
                                ${st.totalClasses > 0 ? `${pct.toFixed(1)}%` : "N/A"}
                            </span>
                        </td>
                        <td>
                            <label class="present-toggle">
                                <input type="checkbox" class="att-checkbox" data-uid="${st.uid}" checked />
                                <span>Present</span>
                            </label>
                        </td>
                        <td>
                            <button type="button" class="btn btn-danger-outline btn-sm" onclick="removeStudent('${st.uid}')">Remove</button>
                        </td>
                    </tr>
                `;
            })
            .join("");
    }

    const historyEl = document.getElementById("session-history-list");
    if (subj.sessions.length === 0) {
        historyEl.innerHTML = `<p class="muted-text small-text">No attendance sessions recorded yet for this subject.</p>`;
    } else {
        historyEl.innerHTML = subj.sessions
            .slice(0, 12)
            .map(
                (ses) => `
                <div class="history-entry">
                    <div>
                        <strong>Date:</strong> ${escapeHtml(ses.date)} &nbsp;|&nbsp; <strong>Time:</strong> ${escapeHtml(ses.time)}
                    </div>
                    <div>
                        <span class="badge-dark">Present: ${ses.presentCount} / ${ses.totalCount}</span>
                    </div>
                </div>
            `
            )
            .join("");
    }
}

// Register Service Worker for Offline PWA Support
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
            console.log("ServiceWorker registration failed:", err);
        });
    });
}

window.addEventListener("online", updateNetworkStatusBadge);
window.addEventListener("offline", updateNetworkStatusBadge);

// Initialize App
setInterval(updateClock, 1000);
updateClock();
updateNetworkStatusBadge();
renderAuthScreen();