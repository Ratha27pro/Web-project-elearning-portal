const STORAGE_KEY = 'elearning_app_3roles_v3';
    const THEME_KEY = 'elearning_theme_mode';
    const ADMIN_USER = 'Ratha';
    const ADMIN_PASS = '2727';
    const localVideoUrls = {};

    const getEmptyState = () => ({
      students: [],
      instructors: [],
      courses: [],
      materials: []
    });

    // Load saved data from this browser. Existing records are kept after closing
    // the tab/browser and opening the project again (unless Reset is used).
    function loadAppData() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return getEmptyState();

        const parsed = JSON.parse(saved);
        const empty = getEmptyState();

        return {
          ...empty,
          ...parsed,
          students: Array.isArray(parsed.students) ? parsed.students.map(s => ({
            ...s,
            checkins: Array.isArray(s.checkins) ? s.checkins : [],
            lessons: Array.isArray(s.lessons) ? s.lessons : [],
            exams: Array.isArray(s.exams) ? s.exams : [],
            enrolledCourses: Array.isArray(s.enrolledCourses) ? s.enrolledCourses : []
          })) : [],
          instructors: Array.isArray(parsed.instructors) ? parsed.instructors : [],
          courses: Array.isArray(parsed.courses) ? parsed.courses : [],
          materials: Array.isArray(parsed.materials) ? parsed.materials : []
        };
      } catch (error) {
        console.error('Could not load saved application data:', error);
        alert('Saved data could not be read. The app will start with empty data.');
        return getEmptyState();
      }
    }

    let appData = loadAppData();
    let currentUser = null;
    let enrollmentsChart, examChart;

    let editingRecord = null;

    function openEditRecord(type, id) {
      if (!currentUser || currentUser.role !== 'admin') return;
      const records = type === 'course' ? appData.courses : type === 'student' ? appData.students : appData.instructors;
      const record = records.find(item => item.id === id);
      if (!record) return;
      editingRecord = { type, id };

      const field = (label, key, val, inputType = 'text', extra = '') => {
        const safe = String(val ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        return `<label class="block"><span class="block text-xs font-semibold text-slate-400 mb-1">${label}</span>
          <input required id="edit-${key}" type="${inputType}" value="${safe}" ${extra}
          class="w-full px-3 py-2 rounded-xl input-field text-sm"></label>`;
      };

      document.getElementById('edit-record-title').textContent =
        type === 'course' ? 'Edit Course' : type === 'student' ? 'Edit Student' : 'Edit Instructor';

      const fields = document.getElementById('edit-record-fields');
      if (type === 'course') {
        fields.innerHTML = field('Course Title', 'title', record.title) +
          field('Instructor Name', 'instructor', record.instructor) +
          field('Price ($)', 'price', record.price, 'number', 'min="0" step="0.01"');
      } else if (type === 'student') {
        fields.innerHTML = field('Full Name', 'name', record.name) +
          field('Username', 'username', record.username) +
          field('Password', 'password', record.password) +
          field('Email', 'email', record.email) +
          field('Course', 'course', record.course) +
          field('Fee ($)', 'fee', record.fee, 'number', 'min="0" step="0.01"');
      } else {
        fields.innerHTML = field('Full Name', 'name', record.name) +
          field('Username', 'username', record.username) +
          field('Password', 'password', record.password) +
          field('Specialty', 'specialty', record.specialty);
      }
      openModal('modal-edit-record');
    }

    function saveEditedRecord(event) {
      event.preventDefault();
      if (!editingRecord || !currentUser || currentUser.role !== 'admin') return;
      const { type, id } = editingRecord;
      const records = type === 'course' ? appData.courses : type === 'student' ? appData.students : appData.instructors;
      const record = records.find(item => item.id === id);
      if (!record) return;
      const val = key => document.getElementById(`edit-${key}`).value.trim();

      if (type === 'course') {
        const oldTitle = record.title, title = val('title'), instructor = val('instructor'), price = Number(val('price'));
        if (!title || !instructor || !Number.isFinite(price) || price < 0) { alert('Please enter valid course details.'); return; }
        Object.assign(record, { title, instructor, price });
        appData.students.forEach(student => {
          (student.enrolledCourses || []).forEach(enrollment => {
            if (enrollment.title === oldTitle) Object.assign(enrollment, { title, price });
          });
          if (student.course === oldTitle) student.course = title;
          if ((student.enrolledCourses || []).length) student.fee = student.enrolledCourses.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
        });
      } else if (type === 'student') {
        const username = val('username'), oldCourse = record.course, course = val('course'), fee = Number(val('fee'));
        if (username === ADMIN_USER || appData.students.some(s => s.id !== id && s.username === username) ||
            appData.instructors.some(i => i.username === username)) { alert('Username already exists.'); return; }
        if (!val('name') || !username || !course || !Number.isFinite(fee) || fee < 0) { alert('Please enter valid student details.'); return; }
        Object.assign(record, { name: val('name'), username, password: val('password'), email: val('email'), course, fee });
        const enrolled = Array.isArray(record.enrolledCourses) ? record.enrolledCourses : [];
        const primary = enrolled.find(item => item.title === oldCourse) || enrolled[0];
        if (primary) Object.assign(primary, { title: course, price: fee });
        else record.enrolledCourses = [{ title: course, price: fee }];
        if (!appData.courses.some(item => item.title.toLowerCase() === course.toLowerCase())) {
          appData.courses.push({ id: Date.now(), title: course, instructor: 'TBA', price: fee });
        }
      } else {
        const oldName = record.name, username = val('username');
        if (username === ADMIN_USER || appData.instructors.some(i => i.id !== id && i.username === username) ||
            appData.students.some(s => s.username === username)) { alert('Username already exists.'); return; }
        if (!val('name') || !username || !val('specialty')) { alert('Please enter valid instructor details.'); return; }
        Object.assign(record, { name: val('name'), username, password: val('password'), specialty: val('specialty') });
        appData.courses.forEach(course => { if (course.instructor === oldName) course.instructor = record.name; });
      }

      editingRecord = null;
      closeModal('modal-edit-record');
      saveData();
    }

    // ==================== THEME (DARK / LIGHT) ====================
    function applyTheme(mode) {
      const isDark = mode === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      localStorage.setItem(THEME_KEY, mode);
      ['login', 'header'].forEach(p => {
        const icon = document.getElementById(`${p}-theme-icon`);
        const label = document.getElementById(`${p}-theme-label`);
        if (icon) icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
        if (label) label.textContent = isDark ? 'Light' : 'Dark';
      });
      if (currentUser) renderAll();
    }

    function toggleTheme() {
      const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
      applyTheme(next);
    }

    function saveData() {
      try {
        // Save every change immediately so it remains after refresh or reopening.
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
      } catch (error) {
        console.error('Could not save application data:', error);
        alert('Could not save data. Please check your browser storage space/settings.');
      }

      if (currentUser) renderAll();
    }

    function resetAllData() {
      if (confirm('Reset ALL data to 0? All accounts, attendance, exams, courses and materials will be cleared.')) {
        appData = getEmptyState();
        localStorage.removeItem(STORAGE_KEY);
        if (currentUser) renderAll();
        alert('All application data has been reset.');
      }
    }

    // Extra safety: save the latest app state when the page is being closed.
    window.addEventListener('pagehide', () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
      } catch (error) {
        console.error('Final save failed:', error);
      }
    });

    // ==================== AUTH ====================
    function handleLogin(e) {
      e.preventDefault();
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;
      const errEl = document.getElementById('login-error');

      if (username === ADMIN_USER && password === ADMIN_PASS) {
        currentUser = { role: 'admin', username: 'Ratha', name: 'Ratha (Admin)' };
        errEl.classList.add('hidden'); enterApp(); return;
      }
      const inst = appData.instructors.find(i => i.username === username && i.password === password);
      if (inst) {
        currentUser = { role: 'instructor', username: inst.username, name: inst.name, id: inst.id };
        errEl.classList.add('hidden'); enterApp(); return;
      }
      const student = appData.students.find(s => s.username === username && s.password === password);
      if (student) {
        currentUser = { role: 'student', username: student.username, name: student.name, id: student.id };
        errEl.classList.add('hidden'); enterApp(); return;
      }
      errEl.textContent = 'Invalid username or password.';
      errEl.classList.remove('hidden');
    }

    function enterApp() {
      document.getElementById('login-screen').classList.add('hidden');
      document.getElementById('main-app').classList.remove('hidden');
      const r = currentUser.role;
      document.getElementById('admin-view').classList.toggle('hidden', r !== 'admin');
      document.getElementById('admin-menu').classList.toggle('hidden', r !== 'admin');
      document.getElementById('instructor-view').classList.toggle('hidden', r !== 'instructor');
      document.getElementById('instructor-menu').classList.toggle('hidden', r !== 'instructor');
      document.getElementById('student-view').classList.toggle('hidden', r !== 'student');
      document.getElementById('student-menu').classList.toggle('hidden', r !== 'student');
      document.getElementById('brand-role').textContent = r === 'admin' ? 'Admin Portal' : r === 'instructor' ? 'Instructor Portal' : 'Student Portal';
      document.getElementById('header-user-name').textContent = currentUser.name;
      document.getElementById('header-avatar').textContent = currentUser.name.slice(0, 2).toUpperCase();
      renderAll();
    }

    function handleLogout() {
      currentUser = null;
      document.getElementById('login-username').value = '';
      document.getElementById('login-password').value = '';
      document.getElementById('video-container-i').innerHTML = '';
      document.getElementById('video-container-s').innerHTML = '';
      document.getElementById('main-app').classList.add('hidden');
      document.getElementById('login-screen').classList.remove('hidden');
    }

    function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
    function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

    function openStudentModal() {
      const sel = document.getElementById('st-course-select');
      sel.innerHTML = `<option value="">-- Select a course (auto-fills price) --</option>` +
        appData.courses.map(c => `<option value="${c.id}">${c.title} — ${formatUSD(c.price)}</option>`).join('');
      openModal('modal-student');
    }

    function onSelectCourseForStudent() {
      const course = appData.courses.find(c => c.id === Number(document.getElementById('st-course-select').value));
      if (course) {
        document.getElementById('st-course').value = course.title;
        document.getElementById('st-fee').value = course.price;
      }
    }

    function openInstructorExamModal() {
      if (appData.students.length === 0) { alert('No students available yet.'); return; }
      document.getElementById('ex-student-select').innerHTML = appData.students.map(s => `<option value="${s.id}">${s.name} (${s.course})</option>`).join('');
      openModal('modal-exam');
    }

    function switchAdminTab(tab) {
      document.querySelectorAll('.admin-tab').forEach(el => el.classList.add('hidden'));
      document.getElementById('tab-' + tab).classList.remove('hidden');
      document.querySelectorAll('#admin-menu .nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    }
    function switchInstructorTab(tab) {
      document.querySelectorAll('.instructor-tab').forEach(el => el.classList.add('hidden'));
      document.getElementById('itab-' + tab).classList.remove('hidden');
      document.querySelectorAll('#instructor-menu .nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.itab === tab));
    }
    function switchStudentTab(tab) {
      document.querySelectorAll('.student-tab').forEach(el => el.classList.add('hidden'));
      document.getElementById('stab-' + tab).classList.remove('hidden');
      document.querySelectorAll('#student-menu .nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.stab === tab));
      if (tab === 's-exams') renderExamChart();
    }

    function startVideoCall(prefix) {
      const room = document.getElementById(`live-room-name-${prefix}`).value.trim().replace(/\s+/g, '') || 'ELearningRoom101';
      document.getElementById(`video-container-${prefix}`).innerHTML = `<iframe
        allow="camera; microphone; fullscreen; display-capture; autoplay"
        src="https://meet.jit.si/${encodeURIComponent(room)}"
        style="width:100%; height:520px; border:0; border-radius:12px;"></iframe>`;
    }

    // ==================== CRUD ====================
    function handleAddStudent(e) {
      e.preventDefault();
      const username = document.getElementById('st-username').value.trim();
      if (username === ADMIN_USER || appData.students.some(s => s.username === username) || appData.instructors.some(i => i.username === username)) {
        alert('Username already exists.'); return;
      }
      const course = document.getElementById('st-course').value.trim();
      const fee = Number(document.getElementById('st-fee').value) || 0;
      appData.students.unshift({
        id: Date.now(),
        name: document.getElementById('st-name').value.trim(),
        username, password: document.getElementById('st-password').value,
        email: document.getElementById('st-email').value.trim(),
        course, enrolledCourses: [{ title: course, price: fee }], fee,
        checkins: [], lessons: [], exams: []
      });
      if (!appData.courses.some(c => c.title.toLowerCase() === course.toLowerCase())) {
        appData.courses.push({ id: Date.now() + 1, title: course, instructor: 'TBA', price: fee });
      }
      e.target.reset(); closeModal('modal-student'); saveData();
    }

    function enrollStudentInCourse(courseId) {
      const st = appData.students.find(s => s.id === currentUser.id);
      const course = appData.courses.find(c => c.id === courseId);
      if (!st || !course) return;
      if (!st.enrolledCourses) st.enrolledCourses = [{ title: st.course, price: st.fee }];
      if (st.enrolledCourses.some(ec => ec.title.toLowerCase() === course.title.toLowerCase())) return;
      st.enrolledCourses.push({ title: course.title, price: course.price });
      st.fee = st.enrolledCourses.reduce((sum, ec) => sum + (Number(ec.price) || 0), 0);
      saveData();
    }

    function handleAddInstructor(e) {
      e.preventDefault();
      const username = document.getElementById('in-username').value.trim();
      if (username === ADMIN_USER || appData.instructors.some(i => i.username === username) || appData.students.some(s => s.username === username)) {
        alert('Username already exists.'); return;
      }
      appData.instructors.unshift({
        id: Date.now(), name: document.getElementById('in-name').value.trim(),
        username, password: document.getElementById('in-password').value,
        specialty: document.getElementById('in-specialty').value.trim()
      });
      e.target.reset(); closeModal('modal-instructor'); saveData();
    }

    function handleAddCourse(e) {
      e.preventDefault();
      appData.courses.unshift({
        id: Date.now(), title: document.getElementById('co-title').value.trim(),
        instructor: document.getElementById('co-instructor').value.trim(),
        price: Number(document.getElementById('co-price').value) || 0
      });
      e.target.reset(); closeModal('modal-course'); saveData();
    }

    function handleAddExamByInstructor(e) {
      e.preventDefault();
      const studentId = Number(document.getElementById('ex-student-select').value);
      const st = appData.students.find(s => s.id === studentId);
      if (!st) return;
      st.exams.push({
        id: Date.now(),
        subject: document.getElementById('ex-subject').value.trim(),
        score: Number(document.getElementById('ex-score').value) || 0,
        instructor: currentUser.name,
        date: new Date().toLocaleDateString('en-US')
      });
      e.target.reset(); closeModal('modal-exam'); saveData();
    }

    function deleteExamByInstructor(studentId, examId) {
      const st = appData.students.find(s => s.id === studentId);
      if (!st) return;
      st.exams = st.exams.filter(ex => ex.id !== examId);
      saveData();
    }

    function handleAddMaterial(e) {
      e.preventDefault();
      const file = document.getElementById('ma-file').files[0];
      const link = document.getElementById('ma-link').value.trim();
      if (!file && !link) { alert('Upload a video file or paste a URL.'); return; }
      const id = Date.now();
      let isLocalVideo = false, fileName = '';
      if (file) { isLocalVideo = true; fileName = file.name; localVideoUrls[id] = URL.createObjectURL(file); }
      appData.materials.unshift({
        id, title: document.getElementById('ma-title').value.trim(),
        course: document.getElementById('ma-course').value.trim(),
        link, isLocalVideo, fileName,
        desc: document.getElementById('ma-desc').value.trim(),
        author: currentUser.name, date: new Date().toLocaleDateString('en-US')
      });
      e.target.reset(); closeModal('modal-material'); saveData();
    }

    function deleteMaterial(id) {
      if (localVideoUrls[id]) { URL.revokeObjectURL(localVideoUrls[id]); delete localVideoUrls[id]; }
      appData.materials = appData.materials.filter(m => m.id !== id); saveData();
    }

    function toggleStudentAttendanceByInstructor(studentId) {
      const day = Math.min(31, Math.max(1, Number(document.getElementById('attendance-day-input').value) || 21));
      const st = appData.students.find(s => s.id === studentId);
      if (!st) return;
      st.checkins = st.checkins.includes(day) ? st.checkins.filter(d => d !== day) : [...st.checkins, day];
      saveData();
    }

    function handleAddLesson(e) {
      e.preventDefault();
      const st = appData.students.find(s => s.id === currentUser.id);
      if (!st) return;
      st.lessons.unshift({
        id: Date.now(), title: document.getElementById('le-title').value.trim(),
        course: document.getElementById('le-course').value.trim(),
        time: document.getElementById('le-time').value.trim(), done: false
      });
      e.target.reset(); closeModal('modal-lesson'); saveData();
    }

    function deleteStudent(id) { appData.students = appData.students.filter(s => s.id !== id); saveData(); }
    function deleteInstructor(id) { appData.instructors = appData.instructors.filter(i => i.id !== id); saveData(); }
    function toggleLessonDone(id) {
      const st = appData.students.find(s => s.id === currentUser.id);
      const l = st?.lessons.find(x => x.id === id);
      if (l) l.done = !l.done; saveData();
    }

    const formatUSD = n => '$' + new Intl.NumberFormat('en-US').format(n);

    function renderMaterialCard(m, canDelete = false) {
      let mediaHtml = '';
      if (m.isLocalVideo && localVideoUrls[m.id]) {
        mediaHtml = `<video controls class="w-full rounded-xl mt-2 bg-black max-h-56" src="${localVideoUrls[m.id]}"></video><p class="text-[11px] text-slate-400 mt-1">${m.fileName}</p>`;
      } else if (m.isLocalVideo) {
        mediaHtml = `<p class="text-xs text-amber-500 mt-2">Local video "${m.fileName}" is only available in the upload session.</p>`;
      }
      const linkHtml = m.link ? `<a href="${m.link}" target="_blank" class="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-xl pastel-purple text-xs font-semibold">Open Link</a>` : '';
      return `<div class="card p-5 space-y-2">
        <div class="flex justify-between items-start">
          <div><h4 class="font-bold">${m.title}</h4><p class="text-xs text-indigo-400 font-semibold">${m.course} • ${m.author} (${m.date})</p></div>
          ${canDelete ? `<button onclick="deleteMaterial(${m.id})" class="text-rose-500 text-xs">Delete</button>` : ''}
        </div>
        <p class="text-sm text-slate-400">${m.desc || ''}</p>
        ${mediaHtml}${linkHtml}
      </div>`;
    }

    function renderAll() {
      if (currentUser.role === 'admin') renderAdminView();
      else if (currentUser.role === 'instructor') renderInstructorView();
      else renderStudentView();
    }

    function renderAdminView() {
      const totalRevenue = appData.students.reduce((sum, s) => sum + (Number(s.fee) || 0), 0);
      document.getElementById('stat-students').textContent = appData.students.length;
      document.getElementById('stat-courses').textContent = appData.courses.length;
      document.getElementById('stat-instructors').textContent = appData.instructors.length;
      document.getElementById('stat-revenue').textContent = formatUSD(totalRevenue);
      document.getElementById('badge-enrollments').textContent = `${appData.students.length} enrollments`;

      document.getElementById('students-table-container').innerHTML = appData.students.length === 0
        ? `<p class="text-center text-slate-400 py-8">No students yet.</p>`
        : `<table class="w-full text-left text-sm"><thead class="text-xs text-slate-400 uppercase border-b"><tr><th class="py-3">Name</th><th>Username</th><th>Password</th><th>Courses</th><th>Fee</th><th class="text-right">Action</th></tr></thead><tbody>${appData.students.map(s => {
            const list = (s.enrolledCourses?.length) ? s.enrolledCourses.map(ec => `${ec.title} (${formatUSD(ec.price)})`).join(', ') : s.course;
            return `<tr class="border-b border-slate-500/10 last:border-0"><td class="py-3 font-semibold">${s.name}</td><td class="font-mono text-xs text-indigo-400">${s.username}</td><td class="font-mono text-xs text-slate-400">${s.password}</td><td class="text-xs">${list}</td><td class="font-semibold text-emerald-500">${formatUSD(s.fee)}</td><td class="text-right whitespace-nowrap"><button onclick="openEditRecord('student', ${s.id})" class="text-indigo-500 text-xs mr-3">Edit</button><button onclick="deleteStudent(${s.id})" class="text-rose-500 text-xs">Delete</button></td></tr>`;
          }).join('')}</tbody></table>`;

      document.getElementById('instructors-table-container').innerHTML = appData.instructors.length === 0
        ? `<p class="text-center text-slate-400 py-8">No instructors yet.</p>`
        : `<table class="w-full text-left text-sm"><thead class="text-xs text-slate-400 uppercase border-b"><tr><th class="py-3">Name</th><th>Username</th><th>Password</th><th>Specialty</th><th class="text-right">Action</th></tr></thead><tbody>${appData.instructors.map(i => `<tr class="border-b border-slate-500/10 last:border-0"><td class="py-3 font-semibold">${i.name}</td><td class="font-mono text-xs text-indigo-400">${i.username}</td><td class="font-mono text-xs text-slate-400">${i.password}</td><td>${i.specialty}</td><td class="text-right whitespace-nowrap"><button onclick="openEditRecord('instructor', ${i.id})" class="text-indigo-500 text-xs mr-3">Edit</button><button onclick="deleteInstructor(${i.id})" class="text-rose-500 text-xs">Delete</button></td></tr>`).join('')}</tbody></table>`;

      document.getElementById('courses-table-container').innerHTML = appData.courses.length === 0
        ? `<p class="text-center text-slate-400 py-8">No courses yet.</p>`
        : `<table class="w-full text-left text-sm"><thead class="text-xs text-slate-400 uppercase border-b"><tr><th class="py-3">Course</th><th>Instructor</th><th>Price</th><th class="text-right">Action</th></tr></thead><tbody>${appData.courses.map(c => `<tr class="border-b border-slate-500/10 last:border-0"><td class="py-3 font-semibold">${c.title}</td><td>${c.instructor}</td><td class="font-semibold text-emerald-500">${formatUSD(c.price)}</td><td class="text-right"><button onclick="openEditRecord('course', ${c.id})" class="text-indigo-500 text-xs">Edit</button></td></tr>`).join('')}</tbody></table>`;

      document.getElementById('enrollments-table-container').innerHTML = document.getElementById('students-table-container').innerHTML;
      document.getElementById('payments-table-container').innerHTML = `<p class="font-bold text-lg mb-3 text-emerald-500">Total Revenue: ${formatUSD(totalRevenue)}</p>` + document.getElementById('students-table-container').innerHTML;
      document.getElementById('reports-summary').innerHTML = `Students: <b>${appData.students.length}</b> | Instructors: <b>${appData.instructors.length}</b> | Courses: <b>${appData.courses.length}</b> | Revenue: <b>${formatUSD(totalRevenue)}</b>`;

      const isDark = document.documentElement.classList.contains('dark');
      const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.2)';
      const tickColor = isDark ? '#94A3B8' : '#64748B';

      const eCtx = document.getElementById('enrollmentsChart').getContext('2d');
      if (enrollmentsChart) enrollmentsChart.destroy();
      enrollmentsChart = new Chart(eCtx, {
        type: 'line',
        data: {
          labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
          datasets: [{
            label: 'Enrollments',
            data: [0,0,0,0,0,0,0,0,0,0,0, appData.students.length],
            borderColor: '#6C63FF',
            backgroundColor: 'rgba(108,99,255,0.15)',
            fill: true,
            tension: 0.4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: tickColor }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { stepSize: 1, color: tickColor }, grid: { color: gridColor } }
          }
        }
      });
    }

    function renderInstructorView() {
      const day = Math.min(31, Math.max(1, Number(document.getElementById('attendance-day-input').value) || 21));
      document.getElementById('instructor-attendance-table').innerHTML = appData.students.length === 0
        ? `<p class="text-center text-slate-400 py-8">No students registered yet.</p>`
        : `<table class="w-full text-left text-sm"><thead class="text-xs text-slate-400 uppercase border-b"><tr><th class="py-3">Student Name</th><th>Course</th><th>Total Days</th><th class="text-right">Status (Dec ${day})</th></tr></thead><tbody>${appData.students.map(s => {
            const present = s.checkins.includes(day);
            return `<tr class="border-b border-slate-500/10 last:border-0"><td class="py-3 font-semibold">${s.name}</td><td class="text-slate-400">${s.course}</td><td>${s.checkins.length} days</td><td class="text-right"><button onclick="toggleStudentAttendanceByInstructor(${s.id})" class="px-3 py-1.5 rounded-xl text-xs font-semibold ${present ? 'bg-emerald-500 text-white' : 'input-field'}">${present ? 'Present' : 'Mark Present'}</button></td></tr>`;
          }).join('')}</tbody></table>`;

      const examRows = appData.students.flatMap(s => (s.exams || []).map(ex => ({ student: s, ex })));
      document.getElementById('instructor-exams-table').innerHTML = examRows.length === 0
        ? `<p class="text-center text-slate-400 py-8">No exam scores recorded yet. Click "+ Add Exam Score".</p>`
        : `<table class="w-full text-left text-sm"><thead class="text-xs text-slate-400 uppercase border-b"><tr><th class="py-3">Student</th><th>Subject</th><th>Score</th><th>Date</th><th class="text-right">Action</th></tr></thead><tbody>${examRows.map(({ student, ex }) => `<tr class="border-b border-slate-500/10 last:border-0"><td class="py-3 font-semibold">${student.name}</td><td>${ex.subject}</td><td class="font-bold text-[#6C63FF]">${ex.score}</td><td class="text-slate-400">${ex.date}</td><td class="text-right"><button onclick="deleteExamByInstructor(${student.id}, ${ex.id})" class="text-rose-500 text-xs">Delete</button></td></tr>`).join('')}</tbody></table>`;

      document.getElementById('instructor-materials-list').innerHTML = appData.materials.length === 0
        ? `<div class="card p-6 col-span-full text-center text-slate-400">No videos or materials posted yet.</div>`
        : appData.materials.map(m => renderMaterialCard(m, true)).join('');
    }

    function renderStudentView() {
      const st = appData.students.find(s => s.id === currentUser.id);
      if (!st) return;
      const enrolledList = (st.enrolledCourses?.length) ? st.enrolledCourses : [{ title: st.course, price: st.fee }];
      document.getElementById('student-welcome').textContent = `Welcome, ${st.name}!`;
      document.getElementById('s-stat-checkins').textContent = st.checkins.length;
      document.getElementById('s-stat-course').textContent = `${enrolledList.length} course(s) • ${formatUSD(st.fee)}`;
      const avg = st.exams.length > 0 ? (st.exams.reduce((s, e) => s + e.score, 0) / st.exams.length).toFixed(1) : 0;
      document.getElementById('s-stat-avg').textContent = avg;

      document.getElementById('student-courses-grid').innerHTML = appData.courses.length === 0
        ? `<div class="card p-6 col-span-full text-center text-slate-400">No courses available yet.</div>`
        : appData.courses.map(c => {
            const isEnrolled = enrolledList.some(ec => ec.title.toLowerCase() === c.title.toLowerCase());
            return `<div class="card p-5 flex flex-col justify-between gap-4"><div><h4 class="font-bold text-lg">${c.title}</h4><p class="text-xs text-slate-400 mt-1">${c.instructor}</p></div><div class="flex items-center justify-between pt-3 border-t border-slate-500/10"><span class="text-lg font-bold text-emerald-500">${formatUSD(c.price)}</span>${isEnrolled ? `<span class="px-3 py-1.5 rounded-xl pastel-green text-xs font-semibold">Enrolled</span>` : `<button onclick="enrollStudentInCourse(${c.id})" class="px-4 py-1.5 rounded-xl bg-[#6C63FF] text-white text-xs font-semibold">Enroll Now</button>`}</div></div>`;
          }).join('');

      let html = `<div></div>`;
      for (let d = 1; d <= 31; d++) {
        const isChecked = st.checkins.includes(d);
        const isToday = d === 21;
        html += `<div class="calendar-day ${isChecked ? 'checked' : 'input-field'} ${isToday ? 'today' : ''}">${d}</div>`;
      }
      document.getElementById('checkin-calendar').innerHTML = html;

      document.getElementById('student-materials-list').innerHTML = appData.materials.length === 0
        ? `<div class="card p-6 col-span-full text-center text-slate-400">No videos or lessons shared yet.</div>`
        : appData.materials.map(m => renderMaterialCard(m, false)).join('');

      document.getElementById('student-lessons-list').innerHTML = st.lessons.length === 0
        ? `<div class="card p-6 text-center text-slate-400">No personal notes added yet.</div>`
        : st.lessons.map(l => `<div class="card p-4 flex items-center justify-between"><div class="flex items-center gap-3"><input type="checkbox" ${l.done ? 'checked' : ''} onchange="toggleLessonDone(${l.id})" class="w-4 h-4 accent-[#6C63FF]" /><div><p class="font-semibold text-sm ${l.done ? 'line-through text-slate-400' : ''}">${l.title}</p><p class="text-xs text-slate-400">${l.course} • ${l.time}</p></div></div></div>`).join('');

      document.getElementById('student-exams-table').innerHTML = st.exams.length === 0
        ? `<p class="text-center text-slate-400 py-4">No exam scores recorded by your instructor yet.</p>`
        : `<table class="w-full text-left text-sm"><thead class="text-xs text-slate-400 uppercase border-b"><tr><th class="py-2">Subject</th><th>Score</th><th>Instructor</th><th>Date</th></tr></thead><tbody>${st.exams.map(e => `<tr class="border-b border-slate-500/10 last:border-0"><td class="py-2 font-semibold">${e.subject}</td><td class="font-bold text-[#6C63FF]">${e.score}</td><td class="text-slate-400">${e.instructor || 'Instructor'}</td><td class="text-slate-400">${e.date}</td></tr>`).join('')}</tbody></table>`;

      const filterEl = document.getElementById('classmate-filter');
      const selected = filterEl.value;
      const uniqueCourses = [...new Set(appData.students.map(s => s.course))];
      filterEl.innerHTML = `<option value="all">All Courses</option>` + uniqueCourses.map(c => `<option value="${c}" ${selected === c ? 'selected' : ''}>${c}</option>`).join('');
      const filtered = selected === 'all' ? appData.students : appData.students.filter(s => s.course === selected);
      document.getElementById('classmates-grid').innerHTML = filtered.map(s => `<div class="card p-4 flex items-center gap-3"><div class="w-10 h-10 rounded-full pastel-purple font-bold flex items-center justify-center">${s.name.slice(0,2).toUpperCase()}</div><div><p class="font-semibold text-sm">${s.name}</p><p class="text-xs text-slate-400">${s.course}</p></div></div>`).join('');
    }

    function renderExamChart() {
      const st = appData.students.find(s => s.id === currentUser.id);
      if (!st) return;
      const isDark = document.documentElement.classList.contains('dark');
      const tickColor = isDark ? '#94A3B8' : '#64748B';
      const ctx = document.getElementById('examChart').getContext('2d');
      if (examChart) examChart.destroy();
      examChart = new Chart(ctx, {
        type: 'bar',
        data: { labels: st.exams.map(e => e.subject), datasets: [{ label: 'Score', data: st.exams.map(e => e.score), backgroundColor: '#6C63FF', borderRadius: 6 }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { x: { ticks: { color: tickColor } }, y: { beginAtZero: true, max: 100, ticks: { color: tickColor } } } }
      });
    }

    // Load saved theme on startup
    applyTheme(localStorage.getItem(THEME_KEY) || 'light');
