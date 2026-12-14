const STORAGE_KEY = 'write_attendance_v2_data';

const defaultData = {
    pin: null, // 4-digit numeric string set by user on first launch
    institutionName: 'My Institution',
    selectedClassId: null,
    selectedSubjectId: null,
    classes: [
        {
            id: 'cls-default-1',
            name: 'Class 10 - Section A',
            subjects: [
                { id: 'sub-default-1', name: 'Mathematics' },
                { id: 'sub-default-2', name: 'Science' }
            ],
            students: [],
            logs: []
        }
    ]
};

let appData = loadData();
let isAuthenticated = false;

function loadData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(defaultData);
        const parsed = JSON.parse(raw);
        return {
            pin: parsed.pin ?? null,
            institutionName: parsed.institutionName || 'My Institution',
            selectedClassId: parsed.selectedClassId ?? null,
            selectedSubjectId: parsed.selectedSubjectId ?? null,
            classes: Array.isArray(parsed.classes) && parsed.classes.length > 0
                ? parsed.classes
                : structuredClone(defaultData.classes)
        };
    } catch (err) {
        console.error('Failed to read local storage:', err);
        return structuredClone(defaultData);
    }
}

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

// Register Service Worker for offline mode
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
            console.warn('Service worker registration failed:', err);
        });
    });
}

// Network badge update
function updateNetworkBadge() {
    const badge = document.getElementById('net-status');
    if (!badge) return;
    if (navigator.onLine) {
        badge.textContent = 'Offline Ready • Online';
    } else {
        badge.textContent = 'Offline Mode Active';
    }
}
window.addEventListener('online', updateNetworkBadge);
window.addEventListener('offline', updateNetworkBadge);

// Date & Time updater
function updateDateTime() {
    const now = new Date();
    const formatted = now.toLocaleString('en-IN', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    });
    const el = document.getElementById('live-datetime');
    if (el) el.textContent = formatted;
}

// PIN & Auth Management
function isValidFourDigitPin(pin) {
    return /^\d{4}$/.test(pin);
}

function renderAuthScreen() {
    const authSection = document.getElementById('auth-section');
    const dashSection = document.getElementById('dashboard-section');
    const logoutBtn = document.getElementById('logout-btn');
    const setupCard = document.getElementById('setup-pin-card');
    const loginCard = document.getElementById('login-pin-card');

    authSection.classList.remove('hidden');
    dashSection.classList.add('hidden');
    logoutBtn.classList.add('hidden');

    if (!appData.pin) {
        setupCard.classList.remove('hidden');
        loginCard.classList.add('hidden');
    } else {
        setupCard.classList.add('hidden');
        loginCard.classList.remove('hidden');
        document.getElementById('login-inst-title').textContent = `${appData.institutionName} — PIN Login`;
    }
}

function setupPin() {
    const instNameInput = document.getElementById('inst-name-setup').value.trim();
    const pin1 = document.getElementById('new-pin').value.trim();
    const pin2 = document.getElementById('confirm-pin').value.trim();
    const errEl = document.getElementById('setup-error');

    errEl.textContent = '';

    if (!isValidFourDigitPin(pin1)) {
        errEl.textContent = 'পাসওয়ার্ড অবশ্যই ঠিক ৪টি সংখ্যার (0–9) হতে হবে।';
        return;
    }

    if (pin1 !== pin2) {
        errEl.textContent = 'দুটি ৪-ডিজিট পাসওয়ার্ড মেলেনি। আবার চেষ্টা করুন।';
        return;
    }

    appData.pin = pin1;
    if (instNameInput) {
        appData.institutionName = instNameInput;
    }
    ensureValidSelection();
    saveData();

    isAuthenticated = true;
    openDashboard();
}

function loginWithPin() {
    const entered = document.getElementById('login-pin').value.trim();
    const errEl = document.getElementById('login-error');
    errEl.textContent = '';

    if (!isValidFourDigitPin(entered)) {
        errEl.textContent = 'অনুগ্রহ করে ৪ সংখ্যার পাসওয়ার্ড লিখুন।';
        return;
    }

    if (entered === appData.pin) {
        document.getElementById('login-pin').value = '';
        isAuthenticated = true;
        openDashboard();
    } else {
        errEl.textContent = 'ভুল ৪-ডিজিট পাসওয়ার্ড! আবার চেষ্টা করুন।';
    }
}

function toggleResetPin() {
    document.getElementById('reset-pin-panel').classList.toggle('hidden');
}

function resetPin() {
    const nextPin = document.getElementById('reset-new-pin').value.trim();
    const errEl = document.getElementById('login-error');

    if (!isValidFourDigitPin(nextPin)) {
        errEl.textContent = 'নতুন পাসওয়ার্ড অবশ্যই ৪টি সংখ্যার হতে হবে।';
        return;
    }

    appData.pin = nextPin;
    saveData();
    document.getElementById('reset-new-pin').value = '';
    document.getElementById('reset-pin-panel').classList.add('hidden');
    errEl.style.color = '#14532D';
    errEl.textContent = 'নতুন ৪-ডিজিট পাসওয়ার্ড সেভ হয়েছে। এখন লগইন করুন।';
    setTimeout(() => {
        errEl.style.color = '';
        errEl.textContent = '';
    }, 3500);
}

function logout() {
    isAuthenticated = false;
    renderAuthScreen();
}

function openDashboard() {
    ensureValidSelection();
    document.getElementById('auth-section').classList.add('hidden');
    document.getElementById('dashboard-section').classList.remove('hidden');
    document.getElementById('logout-btn').classList.remove('hidden');
    renderAll();
}

// Class & Subject Helpers
function ensureValidSelection() {
    if (!appData.classes.length) {
        appData.classes = structuredClone(defaultData.classes);
    }

    let currentClass = appData.classes.find((c) => c.id === appData.selectedClassId);
    if (!currentClass) {
        currentClass = appData.classes[0];
        appData.selectedClassId = currentClass.id;
    }

    if (!Array.isArray(currentClass.subjects) || currentClass.subjects.length === 0) {
        currentClass.subjects = [{ id: `sub-${Date.now()}`, name: 'General' }];
    }

    let currentSubject = currentClass.subjects.find((s) => s.id === appData.selectedSubjectId);
    if (!currentSubject) {
        currentSubject = currentClass.subjects[0];
        appData.selectedSubjectId = currentSubject.id;
    }

    if (!Array.isArray(currentClass.students)) currentClass.students = [];
    if (!Array.isArray(currentClass.logs)) currentClass.logs = [];
}

function getCurrentClass() {
    ensureValidSelection();
    return appData.classes.find((c) => c.id === appData.selectedClassId);
}

function getCurrentSubject(cls) {
    return cls.subjects.find((s) => s.id === appData.selectedSubjectId) || cls.subjects[0];
}

function getStudentSubjectRecord(student, subjectId) {
    if (!student.records) student.records = {};
    if (!student.records[subjectId]) {
        student.records[subjectId] = { total: 0, present: 0 };
    }
    return student.records[subjectId];
}

function addClass() {
    const input = document.getElementById('new-class-name');
    const name = input.value.trim();
    if (!name) {
        alert('ক্লাসের নাম লিখুন।');
        return;
    }

    const newClass = {
        id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name,
        subjects: [{ id: `sub-${Date.now()}`, name: 'General' }],
        students: [],
        logs: []
    };

    appData.classes.push(newClass);
    appData.selectedClassId = newClass.id;
    appData.selectedSubjectId = newClass.subjects[0].id;
    input.value = '';
    saveData();
    renderAll();
}

function addSubject() {
    const input = document.getElementById('new-subject-name');
    const subName = input.value.trim();
    if (!subName) {
        alert('বিষয়ের নাম লিখুন।');
        return;
    }

    const cls = getCurrentClass();
    const newSub = {
        id: `sub-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: subName
    };
    cls.subjects.push(newSub);
    appData.selectedSubjectId = newSub.id;
    input.value = '';
    saveData();
    renderAll();
}

function deleteClass(classId) {
    if (appData.classes.length <= 1) {
        alert('অন্তত ১টি ক্লাস থাকতে হবে।');
        return;
    }
    if (!confirm('এই ক্লাস এবং এর সমস্ত ডেটা মুছে ফেলতে চান?')) return;

    appData.classes = appData.classes.filter((c) => c.id !== classId);
    ensureValidSelection();
    saveData();
    renderAll();
}

function onClassChange() {
    appData.selectedClassId = document.getElementById('active-class-select').value;
    const cls = getCurrentClass();
    appData.selectedSubjectId = cls.subjects[0]?.id || null;
    ensureValidSelection();
    saveData();
    renderAll();
}

function onSubjectChange() {
    appData.selectedSubjectId = document.getElementById('active-subject-select').value;
    saveData();
    renderAll();
}

// Student Management
function addStudent() {
    const idInput = document.getElementById('std-id');
    const nameInput = document.getElementById('std-name');
    const phoneInput = document.getElementById('std-phone');
    const msgEl = document.getElementById('student-msg');

    const stdId = idInput.value.trim();
    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();

    if (!stdId || !name || !phone) {
        msgEl.style.color = '#991B1B';
        msgEl.textContent = 'স্টুডেন্ট আইডি, নাম ও নম্বর—সব তথ্য পূরণ করুন।';
        return;
    }

    const cls = getCurrentClass();
    const duplicate = cls.students.some((s) => s.id.toLowerCase() === stdId.toLowerCase());
    if (duplicate) {
        msgEl.style.color = '#991B1B';
        msgEl.textContent = 'এই ক্লাসে এই Student ID ইতিমধ্যে রয়েছে।';
        return;
    }

    const records = {};
    cls.subjects.forEach((sub) => {
        records[sub.id] = { total: 0, present: 0 };
    });

    cls.students.push({
        id: stdId,
        name,
        phone,
        records
    });

    idInput.value = '';
    nameInput.value = '';
    phoneInput.value = '';
    saveData();
    renderAll();

    msgEl.style.color = '#14532D';
    msgEl.textContent = `"${name}" (${cls.name}) সফলভাবে যুক্ত হয়েছেন।`;
    setTimeout(() => {
        msgEl.textContent = '';
    }, 3000);
}

function deleteStudent(studentId) {
    if (!confirm('এই স্টুডেন্টকে তালিকা থেকে সরাতে চান?')) return;
    const cls = getCurrentClass();
    cls.students = cls.students.filter((s) => s.id !== studentId);
    saveData();
    renderAll();
}

// Attendance Marking
function toggleAllCheckboxes(isChecked) {
    const boxes = document.querySelectorAll('.attendance-checkbox');
    boxes.forEach((box) => {
        box.checked = isChecked;
    });
}

function saveAttendance() {
    const cls = getCurrentClass();
    const subj = getCurrentSubject(cls);

    if (!cls.students.length) {
        alert('আগে এই ক্লাসে স্টুডেন্ট অ্যাড করুন।');
        return;
    }

    let presentCount = 0;
    cls.students.forEach((student) => {
        const checkbox = document.querySelector(`.attendance-checkbox[data-student-id="${student.id}"]`);
        const isPresent = checkbox ? checkbox.checked : false;
        const rec = getStudentSubjectRecord(student, subj.id);
        rec.total += 1;
        if (isPresent) {
            rec.present += 1;
            presentCount += 1;
        }
    });

    const timestamp = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
    });

    cls.logs.unshift({
        id: `log-${Date.now()}`,
        subjectName: subj.name,
        present: presentCount,
        total: cls.students.length,
        time: timestamp
    });
    if (cls.logs.length > 20) cls.logs.length = 20;

    saveData();
    renderAll();
    alert(`${cls.name} — ${subj.name} বিষয়ের অ্যাটেনডেন্স সেভ হয়েছে (${presentCount}/${cls.students.length} Present)।`);
}

// Shortlist (< 75%)
function getBelow75List(cls, subjectId) {
    return cls.students
        .map((student) => {
            const rec = getStudentSubjectRecord(student, subjectId);
            if (rec.total === 0) return null;
            const pct = (rec.present / rec.total) * 100;
            return pct < 75 ? { student, rec, pct } : null;
        })
        .filter(Boolean);
}

function generateShortlist() {
    renderShortlist();
}

// Rendering
function renderAll() {
    const cls = getCurrentClass();
    const subj = getCurrentSubject(cls);

    renderSelectors(cls, subj);
    renderClassOverview();
    renderAttendanceList(cls, subj);
    renderSessionLogs(cls, subj);
    renderShortlist(cls, subj);
    renderStats(cls, subj);
}

function renderSelectors(cls, subj) {
    const classSelect = document.getElementById('active-class-select');
    const subjectSelect = document.getElementById('active-subject-select');

    classSelect.innerHTML = appData.classes
        .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === cls.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
        .join('');

    subjectSelect.innerHTML = cls.subjects
        .map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === subj.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`)
        .join('');

    document.getElementById('attendance-heading').textContent = `Mark Attendance — ${cls.name} (${subj.name})`;
    document.getElementById('attendance-subtext').textContent = `Subject: ${subj.name} • Device Memory Auto-Save Enabled`;
}

function renderClassOverview() {
    const container = document.getElementById('class-overview-list');
    container.innerHTML = appData.classes
        .map((c) => {
            const subNames = (c.subjects || []).map((s) => s.name).join(', ') || 'No subjects';
            return `
                <div class="class-chip">
                    <div>
                        <strong>${escapeHtml(c.name)}</strong> (${(c.students || []).length} students)<br>
                        <span>Subjects: ${escapeHtml(subNames)}</span>
                    </div>
                    ${appData.classes.length > 1
                        ? `<button type="button" class="del-mini-btn" onclick="deleteClass('${c.id}')">Remove</button>`
                        : ''}
                </div>
            `;
        })
        .join('');
}

function renderStats(cls, subj) {
    const belowList = getBelow75List(cls, subj.id);
    document.getElementById('stat-total-students').textContent = cls.students.length;
    document.getElementById('stat-below-75').textContent = belowList.length;
}

function renderAttendanceList(cls, subj) {
    const listEl = document.getElementById('students-attendance-list');
    if (!cls.students.length) {
        listEl.innerHTML = `<div class="empty-state">এই ক্লাসে এখনো কোনো স্টুডেন্ট যুক্ত করা হয়নি। উপরে স্টুডেন্ট অ্যাড করুন।</div>`;
        return;
    }

    listEl.innerHTML = cls.students
        .map((student) => {
            const rec = getStudentSubjectRecord(student, subj.id);
            const hasClasses = rec.total > 0;
            const pct = hasClasses ? ((rec.present / rec.total) * 100).toFixed(1) : '0.0';
            const isLow = hasClasses && parseFloat(pct) < 75;

            return `
                <div class="student-row ${isLow ? 'low-attendance' : ''}">
                    <div class="student-meta">
                        <div>
                            <strong>${escapeHtml(student.name)}</strong>
                            <span class="id-tag">ID: ${escapeHtml(student.id)}</span>
                        </div>
                        <div class="sub-info">
                            Phone: ${escapeHtml(student.phone)} &bull;
                            ${escapeHtml(subj.name)}: <strong>${rec.present}/${rec.total}</strong> classes
                            ${hasClasses
                                ? `<span class="pct-badge ${isLow ? 'pct-low' : 'pct-ok'}">${pct}%</span>`
                                : `<span class="pct-badge">No record yet</span>`}
                        </div>
                    </div>
                    <div class="student-actions">
                        <label class="present-toggle">
                            <input type="checkbox" class="attendance-checkbox" data-student-id="${escapeHtml(student.id)}" checked>
                            <span>Present</span>
                        </label>
                        <button type="button" class="btn btn-outline-dark btn-sm" onclick="deleteStudent('${escapeHtml(student.id)}')">Delete</button>
                    </div>
                </div>
            `;
        })
        .join('');
}

function renderSessionLogs(cls, subj) {
    const logsEl = document.getElementById('session-logs');
    const matchingLogs = (cls.logs || []).filter((l) => l.subjectName === subj.name);

    if (!matchingLogs.length) {
        logsEl.innerHTML = `<div class="empty-state">${escapeHtml(subj.name)} বিষয়ের কোনো পূর্ববর্তী রেকর্ড নেই।</div>`;
        return;
    }

    logsEl.innerHTML = matchingLogs
        .slice(0, 8)
        .map((log) => `
            <div class="log-item">
                <strong>${escapeHtml(log.subjectName)}</strong> — Present: <strong>${log.present}/${log.total}</strong> &bull; <span>${escapeHtml(log.time)}</span>
            </div>
        `)
        .join('');
}

function renderShortlist(cls = getCurrentClass(), subj = getCurrentSubject(cls)) {
    const container = document.getElementById('shortlist-container');
    const defaulters = getBelow75List(cls, subj.id);

    if (!defaulters.length) {
        container.innerHTML = `<div class="empty-state">${escapeHtml(cls.name)} (${escapeHtml(subj.name)})-তে ৭৫%-এর নিচে কোনো স্টুডেন্ট নেই।</div>`;
        return;
    }

    container.innerHTML = defaulters
        .map(({ student, rec, pct }) => `
            <div class="shortlist-card-item">
                <h4>${escapeHtml(student.name)} (ID: ${escapeHtml(student.id)})</h4>
                <p><strong>Attendance:</strong> ${pct.toFixed(1)}% (${rec.present}/${rec.total} classes)</p>
                <p><strong>Phone:</strong> ${escapeHtml(student.phone)}</p>
                <p><strong>Class &amp; Subject:</strong> ${escapeHtml(cls.name)} • ${escapeHtml(subj.name)}</p>
            </div>
        `)
        .join('');
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Initialize App
updateDateTime();
setInterval(updateDateTime, 1000);
updateNetworkBadge();
renderAuthScreen();