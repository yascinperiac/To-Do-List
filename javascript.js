// ===== Sélecteurs globaux =====
const taskList = document.getElementById("taskList");
const taskInput = document.getElementById("taskInput");
const progressText = document.getElementById("progressText");
const progressFill = document.getElementById("progressFill");
const progressCircle = document.getElementById("progressCircle");
const filterButtons = document.querySelectorAll(".filter-btn");
const taskCounter = document.getElementById("taskCounter");
const themeToggle = document.getElementById("themeToggle");

// Pro actions
const exportCsvBtn = document.getElementById("exportCsv");
const exportJsonBtn = document.getElementById("exportJson");
const clearCompletedBtn = document.getElementById("clearCompleted");
const toggleStatsBtn = document.getElementById("toggleStats");
const statsPanel = document.getElementById("statsPanel");
const createdTodayEl = document.getElementById("createdToday");
const completedTodayEl = document.getElementById("completedToday");
const completed7dEl = document.getElementById("completed7d");

// Chart
let weeklyChart;

// ===== LocalStorage =====
const STORAGE_KEY = "todo.tasks.v2"; // v2: id + timestamps
const FILTER_KEY = "todo.filter.v1";
const THEME_KEY  = "todo.theme.v1";

// ===== State =====
let currentFilter = localStorage.getItem(FILTER_KEY) || "all";
let currentP = 100;
let targetP = 100;
let rafId = null;
let lastPercent = 100; // pour détecter le passage à 100%

// ===== Utils =====
const now = () => new Date();
const toISODate = (d) => new Date(d).toISOString();
const isSameDay = (a, b) => {
  const da = new Date(a), db = new Date(b);
  return da.getFullYear()===db.getFullYear() && da.getMonth()===db.getMonth() && da.getDate()===db.getDate();
};
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate()-n); d.setHours(0,0,0,0); return d; };

// ===== Storage helpers =====
function readTasksFromDOM() {
  return [...taskList.children].map(li => ({
    id: li.dataset.id || crypto.randomUUID(),
    text: li.querySelector(".task-text")?.textContent ?? "",
    completed: li.classList.contains("completed"),
    createdAt: li.dataset.createdAt || toISODate(now()),
    completedAt: li.dataset.completedAt || null
  }));
}
function saveTasks() {
  const data = readTasksFromDOM();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
function loadTasks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return;
    arr.forEach(rec => {
      const id = rec.id || crypto.randomUUID();
      const createdAt = rec.createdAt || toISODate(now());
      const completedAt = rec.completedAt || (rec.completed ? toISODate(now()) : null);
      const li = createTaskElement(rec.text, Boolean(rec.completed), id, createdAt, completedAt);
      taskList.appendChild(li);
    });
  } catch {}
}

// ===== Thème =====
function applyTheme(theme){
  document.body.classList.toggle("dark", theme === "dark");
  themeToggle.innerHTML = theme === "dark"
    ? '<ion-icon name="sunny-outline"></ion-icon>'
    : '<ion-icon name="moon-outline"></ion-icon>';
}
function initTheme(){
  const saved = localStorage.getItem(THEME_KEY) || "light";
  applyTheme(saved);
}
function toggleTheme(){
  const next = document.body.classList.contains("dark") ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
}

// ===== Création d'un <li> =====
function createTaskElement(text, completed = false, id = crypto.randomUUID(), createdAt = toISODate(now()), completedAt = null) {
  const li = document.createElement("li");
  li.dataset.id = id;
  li.dataset.createdAt = createdAt;
  if (completed) {
    li.classList.add("completed");
    if (completedAt) li.dataset.completedAt = completedAt;
  }

  // Checkbox
  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = "task-check";
  check.checked = completed;
  check.addEventListener("change", () => {
    li.classList.toggle("completed", check.checked);
    li.dataset.completedAt = check.checked ? toISODate(now()) : "";
    updateEverything();
  });

  // Texte
  const span = document.createElement("span");
  span.className = "task-text";
  span.textContent = text;

  // Éditer
  const editButton = document.createElement("button");
  editButton.classList.add("modify");
  editButton.innerHTML = '<ion-icon name="pencil-outline"></ion-icon>';
  editButton.addEventListener("click", () => editTask(li));

  // Supprimer
  const deleteButton = document.createElement("button");
  deleteButton.classList.add("delete");
  deleteButton.innerHTML = '<ion-icon name="trash-outline"></ion-icon>';
  deleteButton.addEventListener("click", () => deleteTask(li));

  li.appendChild(check);
  li.appendChild(span);
  li.appendChild(editButton);
  li.appendChild(deleteButton);

  return li;
}

// ===== Actions =====
function addTask() {
  const text = taskInput.value.trim();
  if (text === "") return;
  const li = createTaskElement(text, false);
  taskList.appendChild(li);
  taskInput.value = "";
  updateEverything();
}
function editTask(task) {
  const textEl = task.querySelector(".task-text");
  const current = textEl.textContent;
  const updated = prompt("Modifier la tâche :", current);
  if (updated === null) return;
  const trimmed = updated.trim();
  if (trimmed === "") return;
  textEl.textContent = trimmed;
  updateEverything();
}
function deleteTask(task) {
  task.remove();
  updateEverything();
}

// ===== Filtres =====
function setFilter(filter){
  currentFilter = filter;
  localStorage.setItem(FILTER_KEY, filter);
  filterButtons.forEach(btn => {
    const active = btn.dataset.filter === filter;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  applyFilter();
}
function applyFilter(){
  [...taskList.children].forEach(li => {
    const done = li.classList.contains("completed");
    let show = true;
    if (currentFilter === "active") show = !done;
    if (currentFilter === "completed") show = done;
    li.style.display = show ? "" : "none";
  });
}

// ===== Compteur =====
function updateCounter(percent){
  const total = taskList.children.length;
  const active = [...taskList.children].filter(li => !li.classList.contains("completed")).length;
  const label = active <= 1 ? "restante" : "restantes";
  if (taskCounter) {
    taskCounter.textContent = `${active} ${label} / ${total}`;
    // 🎉 Badge success si tout est complété
    if (percent === 100 && total > 0) {
      taskCounter.classList.add("success");
    } else {
      taskCounter.classList.remove("success");
    }
  }
}

// ===== Progression (barre + cercle fluide) =====
function animateCircle() {
  const diff = targetP - currentP;
  if (Math.abs(diff) < 0.5) {
    currentP = targetP;
    progressCircle.style.setProperty("--p", currentP);
    progressCircle.setAttribute("data-p", Math.round(currentP));
    rafId = null;
    return;
  }
  currentP += diff * 0.15;
  progressCircle.style.setProperty("--p", currentP);
  progressCircle.setAttribute("data-p", Math.round(currentP));
  rafId = requestAnimationFrame(animateCircle);
}
function startCircleAnimation(toPercent) {
  targetP = toPercent;
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(animateCircle);
}
function updateProgress() {
  const total = taskList.children.length;
  const completed = taskList.querySelectorAll(".completed").length;
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100);

  if (progressText) progressText.textContent = percent + "%";
  if (progressFill) progressFill.style.width = percent + "%";
  if (progressCircle) startCircleAnimation(percent);

  updateCounter(percent);

  // 🔔 Pulse quand on atteint 100% (et qu'on n'y était pas avant)
  if (taskCounter && percent === 100 && lastPercent !== 100 && total > 0) {
    taskCounter.classList.add("success", "pulse");
    setTimeout(() => taskCounter.classList.remove("pulse"), 650);
  }
  lastPercent = percent;

  return percent;
}


// ===== Dashboard (stats + chart) =====
function computeStats(){
  const all = readTasksFromDOM();
  const today = now();
  const createdToday = all.filter(t => isSameDay(t.createdAt, today)).length;
  const completedToday = all.filter(t => t.completedAt && isSameDay(t.completedAt, today)).length;
  const labels = [];
  const data = [];
  for (let i = 6; i >= 0; i--){
    const dayStart = daysAgo(i);
    const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate()+1);
    labels.push(dayStart.toLocaleDateString(undefined, { weekday:'short' }));
    const count = all.filter(t => {
      if (!t.completedAt) return false;
      const d = new Date(t.completedAt);
      return d >= dayStart && d < dayEnd;
    }).length;
    data.push(count);
  }
  const sum7d = data.reduce((a,b)=>a+b,0);
  return { createdToday, completedToday, sum7d, labels, data };
}
function renderStats(){
  const { createdToday, completedToday, sum7d, labels, data } = computeStats();
  if (createdTodayEl) createdTodayEl.textContent = createdToday;
  if (completedTodayEl) completedTodayEl.textContent = completedToday;
  if (completed7dEl) completed7dEl.textContent = sum7d;
  const ctx = document.getElementById("weeklyChart");
  if (!ctx) return;
  if (weeklyChart) { weeklyChart.destroy(); }
  weeklyChart = new Chart(ctx, {
    type: "bar",
    data: { labels, datasets: [{ label: "Terminées / jour", data, borderWidth: 1 }] },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision:0 } } }
    }
  });
}

// ===== Exports / Purge =====
function exportCSV(){
  const rows = readTasksFromDOM();
  const headers = ["id","text","completed","createdAt","completedAt"];
  const csv = [
    headers.join(","),
    ...rows.map(r => headers.map(h => {
      const val = (r[h] ?? "").toString().replace(/"/g,'""');
      return `"${val}"`;
    }).join(","))
  ].join("\n");
  downloadFile("todo_export.csv", new Blob([csv], { type:"text/csv;charset=utf-8" }));
}
function exportJSON(){
  const rows = readTasksFromDOM();
  const json = JSON.stringify(rows, null, 2);
  downloadFile("todo_export.json", new Blob([json], { type:"application/json" }));
}
function downloadFile(filename, blob){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  URL.revokeObjectURL(a.href);
  a.remove();
}
function clearCompleted(){
  [...taskList.querySelectorAll(".completed")].forEach(li => li.remove());
  updateEverything();
}

// ===== Routine centrale =====
function updateEverything(){
  updateProgress();
  applyFilter();
  saveTasks();
  if (!statsPanel.hasAttribute("hidden")) renderStats();
}

// ===== Listeners UI =====
filterButtons.forEach(btn => {
  btn.addEventListener("click", () => setFilter(btn.dataset.filter));
});
if (taskInput) {
  taskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addTask();
  });
}
if (themeToggle) themeToggle.addEventListener("click", toggleTheme);
if (exportCsvBtn) exportCsvBtn.addEventListener("click", exportCSV);
if (exportJsonBtn) exportJsonBtn.addEventListener("click", exportJSON);
if (clearCompletedBtn) clearCompletedBtn.addEventListener("click", clearCompleted);
if (toggleStatsBtn){
  toggleStatsBtn.addEventListener("click", () => {
    const isHidden = statsPanel.hasAttribute("hidden");
    if (isHidden) { statsPanel.removeAttribute("hidden"); renderStats(); }
    else { statsPanel.setAttribute("hidden",""); }
  });
}

// ===== Init =====
initTheme();
loadTasks();
setFilter(currentFilter);
updateEverything();