const STORAGE = {
  plan: "gym-tracker-workout-plan-v2",
  log: "gym-tracker-workout-log-v2",
  settings: "gym-tracker-settings-v2",
  performance: "gym-tracker-performance-v2",
  streak: "gym-tracker-daily-streak-v2",
  results: "gym-tracker-results-v2",
  account: "gym-tracker-account-v2",
  crystals: "gym-tracker-crystals-v2"
};

const DAYS = ["Push Day", "Pull Day", "Leg Day", "Core"];
const LOG_FILTERS = ["All", "Improvements", "Decreases", "Edits", "Push Day", "Pull Day", "Leg Day", "Core"];
const WEEK_SPLIT = [
  { label: "Monday", day: "Push Day", button: "Open Push Plan" },
  { label: "Tuesday", day: "Pull Day", button: "Open Pull Plan" },
  { label: "Wednesday", day: "Leg Day", button: "Open Leg Plan" },
  { label: "Thursday", day: "Push Day", button: "Open Push Plan" },
  { label: "Friday", day: "Pull Day", button: "Open Pull Plan" },
  { label: "Saturday", day: "Core", display: "Core / Optional", button: "Open Core Plan" },
  { label: "Sunday", day: "Rest / Prep", display: "Rest / Prep", button: "" }
];

const uid = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const $ = (id) => document.getElementById(id);

const DEFAULT_SETTINGS = { darkMode: true, weightUnit: "lb", appTitle: "BE BETTER", currentWorkoutDay: "auto" };
const DEFAULT_STREAK = { current: 0, best: 0, lastCountedDate: "", lastOpenDate: "" };
const DEFAULT_PLAN = createDefaultPlan();

const state = {
  plan: loadWorkoutPlan(),
  log: loadWorkoutLog(),
  settings: loadSettings(),
  results: loadResults(),
  crystals: loadCrystals(),
  account: loadAccount(),
  streak: loadStreak(),
  activeDay: "Push Day",
  logFilter: "All"
};

document.addEventListener("DOMContentLoaded", init);

function init() {
  updateWeekdayStreak();
  syncCrystalUnlocks(false);
  applyTheme();
  bindEvents();
  renderAll();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("service-worker.js").catch(() => {});
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));
  document.querySelectorAll("[data-jump]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.jump)));
  $("menuToggle").addEventListener("click", () => $("sidebar").classList.toggle("open"));
  $("saveDashboardBtn").addEventListener("click", saveDashboardExerciseChanges);
  $("saveDashboardExercisesBtn").addEventListener("click", saveDashboardExerciseChanges);
  $("openTodayPlanBtn").addEventListener("click", () => openPlan(todaysWorkout()));
  $("saveWorkoutPlanBtn").addEventListener("click", saveWorkoutPlanChanges);
  $("savePerformanceBtn").addEventListener("click", () => {
    savePerformance(buildPerformance());
    showToast("Performance saved");
  });
  $("saveResultsBtn").addEventListener("click", () => {
    saveResults({ ...state.results, savedAt: new Date().toISOString() });
    state.results = loadResults();
    renderResults();
    showToast("Results saved");
  });
  $("saveMilestonesBtn").addEventListener("click", saveMilestonesFromInputs);
  $("currentWorkoutDay").addEventListener("change", () => {
    state.settings.currentWorkoutDay = $("currentWorkoutDay").value;
    renderDashboard();
  });
  $("saveSettingsBtn").addEventListener("click", saveSettingsFromForm);
}

function renderAll() {
  renderChrome();
  renderAccountStrip();
  renderDashboard();
  renderWorkoutTabs();
  renderWorkoutPlan();
  renderLogFilters();
  renderWorkoutLog();
  renderPerformance();
  renderResults();
  renderMilestones();
  renderSettings();
}

function showPage(page) {
  document.querySelectorAll(".page").forEach((section) => section.classList.toggle("active", section.id === page));
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
  if (page === "workouts") {
    renderWorkoutTabs();
    renderWorkoutPlan();
  }
  if (page === "dashboard") renderDashboard();
  if (page === "workout-lag") {
    renderWorkoutLog();
    renderPerformance();
  }
  if (page === "results") renderResults();
  if (page === "milestones") renderMilestones();
  if (page === "settings") renderSettings();
  $("sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderChrome() {
  const title = state.settings.appTitle || "BE BETTER";
  document.querySelector(".app-header h1").textContent = title;
  document.querySelector(".mobile-topbar span").textContent = title;
  document.title = title;
}

function renderDashboard() {
  const today = todaysWorkout();
  const next = nextWorkout();
  renderDashboardStreakMini();
  $("todayWorkoutSummary").innerHTML = workoutSummary(today, todayMotivation(today));
  $("nextWorkoutSummary").innerHTML = workoutSummary(next, "Stay ready for the next session.");
  $("dashboardCrystalPreview").innerHTML = renderCrystalPreview();
  $("weeklySplit").innerHTML = WEEK_SPLIT.map(splitCard).join("");
  $("dashboardWorkoutTitle").textContent = `${today} Plan`;
  $("dashboardWorkoutSubtitle").textContent = today === "Rest / Prep" ? "Rest, prep, and recover." : "Edit today's lifts directly here.";
  $("dashboardWorkoutExercises").innerHTML = today === "Rest / Prep" ? emptyState("Rest / Prep day.", "Use today to recover, prep meals, and get ready for the next lift.", "", "") : workoutPlanMarkup(today, "dashboard");
  bindExerciseSaveButtons();
  bindSplitButtons();
}

function renderDashboardStreakMini() {
  const level = streakLevel(state.streak.current);
  $("dashboardStreakMini").innerHTML = `<span class="mini-flame ${level.className}"></span><strong>${state.streak.current}</strong><em>weekday streak</em>`;
}

function renderAccountStrip() {
  const level = accountLevel();
  $("accountLevelStrip").innerHTML = `
    <div class="account-card">
      ${accountBadge(level)}
      <div>
        <p class="eyebrow">Account Level</p>
        <h3>LVL ${level}</h3>
        <span class="muted">${crystalCount()} crystals earned / ${nextLevelNeed(level)} for next level</span>
        <div class="progress-bar" style="--value:${accountProgress(level)}%"><span></span></div>
      </div>
    </div>
  `;
}

function workoutSummary(day, line) {
  if (day === "Rest / Prep") {
    return `<div class="workout-summary"><h4>Rest / Prep</h4><p>${escapeHtml(line)}</p><span class="pill">No required lift</span></div>`;
  }
  return `<div class="workout-summary"><h4>${escapeHtml(day)}</h4><p>${escapeHtml(line)}</p><span class="pill">${countDayExercises(day)} exercises</span></div>`;
}

function splitCard(item) {
  const display = item.display || item.day;
  const button = item.button ? `<button class="secondary-button split-open" data-open-plan="${escapeAttr(item.day)}">${escapeHtml(item.button)}</button>` : `<span class="muted">No lift required</span>`;
  return `<div class="split-card"><div><strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(display)}</span></div>${button}</div>`;
}

function renderWorkoutTabs() {
  $("workoutTabs").innerHTML = DAYS.map((day) => `<button class="sub-tab ${day === state.activeDay ? "active" : ""}" data-day="${escapeAttr(day)}" onclick="selectWorkoutDay('${escapeAttr(day)}')" type="button">${escapeHtml(day)}</button>`).join("");
}

function renderWorkoutPlan() {
  $("workoutPlanArea").innerHTML = workoutPlanMarkup(state.activeDay, "workouts");
  bindExerciseSaveButtons();
}

function selectWorkoutDay(day) {
  if (!DAYS.includes(day)) return;
  state.activeDay = day;
    renderWorkoutTabs();
    renderWorkoutPlan();
}

function workoutPlanMarkup(day, source) {
  const plan = state.plan[day];
  if (!plan) return emptyState("No plan for this day.", "Choose another workout day.", "", "");
  return `
    <article class="workout-day-card">
      <div class="panel-title">
        <div>
          <h3>${escapeHtml(day)}</h3>
          <span class="muted">${escapeHtml(plan.schedule)}</span>
        </div>
        <span class="pill">${countDayExercises(day)} exercises</span>
      </div>
      <div class="workout-section">
        ${plan.groups.map((group) => `
          <div class="muscle-heading"><span>${escapeHtml(group.muscle)}</span></div>
          ${group.exercises.map((item) => exerciseCard(day, group.muscle, item, source)).join("")}
        `).join("")}
      </div>
    </article>
  `;
}

function exerciseCard(day, muscle, item, source) {
  return `
    <article class="exercise-card" data-source="${escapeAttr(source)}" data-exercise-id="${escapeAttr(item.id)}" data-day="${escapeAttr(day)}" data-muscle="${escapeAttr(muscle)}">
      <div class="exercise-top">
        <div>
          <h3>${escapeHtml(item.name)}</h3>
          <span class="muted">${escapeHtml(muscle)} / ${escapeHtml(day)}</span>
        </div>
        <button class="secondary-button" data-save-exercise="${escapeAttr(item.id)}" type="button">Save Update</button>
      </div>
      <div class="exercise-fields">
        <label>Exercise name<input data-field="name" value="${escapeAttr(item.name)}"></label>
        <label>Current weight<input data-field="weight" inputmode="decimal" type="number" step="0.5" value="${escapeAttr(item.weight)}" placeholder="0"></label>
        <label>Reps<input data-field="reps" inputmode="numeric" value="${escapeAttr(item.reps)}" placeholder="8"></label>
        <label>Sets / notation<input data-field="sets" value="${escapeAttr(item.sets)}" placeholder="2xF"></label>
        <label>Notes<textarea data-field="notes" placeholder="Form, tempo, machine setting">${escapeHtml(item.notes)}</textarea></label>
      </div>
    </article>
  `;
}

function bindExerciseSaveButtons() {
  document.querySelectorAll("[data-save-exercise]").forEach((button) => button.addEventListener("click", () => {
    const card = button.closest(".exercise-card");
    const changed = saveExerciseFromCard(card);
    showToast(changed ? "Workout updated" : "No changes to save");
  }));
}

function saveDashboardExerciseChanges() {
  const changes = saveCards(document.querySelectorAll('#dashboardWorkoutExercises .exercise-card'));
  showToast(changes ? "Workout updated" : "No changes to save");
}

function saveWorkoutPlanChanges() {
  const changes = saveCards(document.querySelectorAll('#workoutPlanArea .exercise-card'));
  showToast(changes ? "Workout changes saved" : "No changes to save");
}

function saveCards(cards) {
  let changes = 0;
  cards.forEach((card) => { if (saveExerciseFromCard(card, false)) changes += 1; });
  if (changes) {
    persistPlanAndLog();
    renderAll();
  }
  return changes;
}

function saveExerciseFromCard(card, shouldRender = true) {
  if (!card) return false;
  const found = findExercise(card.dataset.exerciseId);
  if (!found) return false;
  const next = {};
  card.querySelectorAll("[data-field]").forEach((input) => next[input.dataset.field] = input.value.trim());
  const entries = [];
  ["name", "weight", "reps", "sets", "notes"].forEach((field) => {
    const oldValue = String(found.exercise[field] ?? "");
    const newValue = String(next[field] ?? "");
    if (oldValue !== newValue) {
      entries.push(createLogEntry({
        exerciseId: found.exercise.id,
        day: found.day,
        muscle: found.muscle,
        exerciseName: field === "name" ? (oldValue || newValue) : found.exercise.name,
        field,
        oldValue,
        newValue,
        notes: next.notes
      }));
    }
  });
  if (!entries.length) return false;
  Object.assign(found.exercise, next);
  state.log = [...entries, ...state.log];
  persistPlanAndLog();
  syncCrystalUnlocks(true);
  if (shouldRender) renderAll();
  return true;
}

function createLogEntry({ exerciseId, day, muscle, exerciseName, field, oldValue, newValue, notes }) {
  return {
    id: uid(),
    exerciseId,
    timestamp: new Date().toISOString(),
    day,
    muscle,
    exerciseName,
    field,
    oldValue,
    newValue,
    changeType: classifyChange(field, oldValue, newValue),
    notes: field === "notes" ? newValue : notes || ""
  };
}

function classifyChange(field, oldValue, newValue) {
  if (field === "weight" || field === "reps") {
    const oldNum = parseNumber(oldValue);
    const newNum = parseNumber(newValue);
    if (newNum > oldNum) return "Improvement";
    if (newNum < oldNum) return "Decrease";
  }
  return "Edit";
}

function renderLogFilters() {
  $("logFilters").innerHTML = LOG_FILTERS.map((filter) => `<button class="filter-button ${filter === state.logFilter ? "active" : ""}" data-filter="${escapeAttr(filter)}">${escapeHtml(filter)}</button>`).join("");
  document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
    state.logFilter = button.dataset.filter;
    renderLogFilters();
    renderWorkoutLog();
  }));
}

function renderWorkoutLog() {
  const filtered = filteredLogs();
  $("workoutLogList").innerHTML = filtered.map(logCard).join("") || emptyState("No log entries for this filter.", "Save an exercise change to create clean history.", "Open Workouts", "workouts");
  document.querySelectorAll("[data-delete-log]").forEach((button) => button.addEventListener("click", () => deleteLogEntry(button.dataset.deleteLog)));
}

function renderResults() {
  syncCrystalUnlocks(false);
  $("resultsPage").innerHTML = `
    <section class="result-hero panel">
      ${renderProgressPath()}
    </section>
    <section class="results-grid top">
      <article class="panel visual-panel muscle-feature">
        <div class="panel-title"><h3>Muscle Map Progress</h3><span class="pill">${escapeHtml(todaysWorkout())}</span></div>
        ${renderMuscleMap()}
      </article>
      <article class="panel visual-panel">
        <div class="panel-title"><h3>Account Badge Preview</h3><span class="pill">LVL ${accountLevel()}</span></div>
        ${renderBadgePreview()}
      </article>
    </section>
    <section class="results-grid">
      <article class="panel"><div class="panel-title"><h3>Muscle Fatigue Meter</h3><span class="muted">Based on recent log activity.</span></div><div class="fatigue-grid">${renderFatigue()}</div></article>
      <article class="panel"><div class="panel-title"><h3>Today's Intensity</h3><span class="muted">Sets, reps, weight, and edits.</span></div>${renderIntensityGauge()}</article>
    </section>
    <section class="panel">
      <div class="panel-title"><h3>Before / After Lift Cards</h3><span class="muted">Video-game style stat upgrades.</span></div>
      <div class="upgrade-grid">${renderUpgradeCards()}</div>
    </section>
  `;
  document.querySelectorAll("[data-open-plan]").forEach((button) => button.addEventListener("click", () => openPlan(button.dataset.openPlan)));
}

function renderProgressPath() {
  const today = todaysWorkout();
  const completed = loggedDaysThisWeek();
  return `
    <div class="path-title">
      <div><p class="eyebrow">Workout Progress Path</p><h3>This week's map</h3></div>
      <span class="pill">${escapeHtml(today)} today</span>
    </div>
    <div class="week-path">
      ${WEEK_SPLIT.map((item) => {
        const isToday = item.day === today || item.display === today;
        const isDone = completed.has(item.day);
        const isRest = item.day === "Rest / Prep";
        return `<div class="path-node ${isToday ? "today" : ""} ${isDone ? "done" : ""} ${isRest ? "rest" : ""}">
          <span>${escapeHtml(item.label.slice(0, 3))}</span>
          <strong>${escapeHtml(item.display || item.day)}</strong>
        </div>`;
      }).join("")}
    </div>
  `;
}

function renderMuscleMap() {
  const counts = muscleVolumeForToday();
  const activeGroups = activeMusclesForToday();
  const zones = [["Chest", "Chest"], ["Back", "Back"], ["Shoulders", "Shoulders"], ["Arms", "Arms"], ["Legs", "Legs"], ["Core", "Core"]];
  const activeClass = (group) => activeGroups.has(group) ? "active" : "inactive";
  return `<div class="muscle-map">
    <div class="body-figure human-map" aria-hidden="true">
      <div class="human-head"></div>
      <div class="neck"></div>
      <div class="trap left"></div>
      <div class="trap right"></div>
      <div class="human-torso"></div>
      <div class="anatomy-highlight shoulders ${activeClass("Shoulders")}"></div>
      <div class="anatomy-highlight chest ${activeClass("Chest")}"></div>
      <div class="anatomy-highlight back ${activeClass("Back")}"></div>
      <div class="anatomy-highlight core ${activeClass("Core")}"></div>
      <div class="torso-line one"></div>
      <div class="torso-line two"></div>
      <div class="torso-line three"></div>
      <div class="human-arm upper left"></div>
      <div class="human-arm upper right"></div>
      <div class="human-arm fore left"></div>
      <div class="human-arm fore right"></div>
      <div class="anatomy-highlight arms left ${activeClass("Arms")}"></div>
      <div class="anatomy-highlight arms right ${activeClass("Arms")}"></div>
      <div class="human-hand left"></div>
      <div class="human-hand right"></div>
      <div class="hip"></div>
      <div class="human-leg quad left"></div>
      <div class="human-leg quad right"></div>
      <div class="human-leg calf left"></div>
      <div class="human-leg calf right"></div>
      <div class="muscle-strand left"></div>
      <div class="muscle-strand right"></div>
      <div class="anatomy-highlight legs left ${activeClass("Legs")}"></div>
      <div class="anatomy-highlight legs right ${activeClass("Legs")}"></div>
      <div class="human-foot left"></div>
      <div class="human-foot right"></div>
      ${zones.map(([key, label]) => `<span class="muscle-zone ${key.toLowerCase()} ${activeGroups.has(key) ? "active" : "inactive"}" style="--count:${counts[key] || 0}">${escapeHtml(label)}</span>`).join("")}
    </div>
    <div class="muscle-legend">
      ${zones.map(([key]) => `<div><strong>${escapeHtml(key)}</strong><span>${counts[key] || 0} logs</span></div>`).join("")}
    </div>
  </div>`;
}

function muscleVolumeForToday() {
  const day = todaysWorkout();
  const counts = { Chest: 0, Back: 0, Shoulders: 0, Arms: 0, Legs: 0, Core: 0 };
  if (day !== "Rest / Prep" && state.plan[day]) {
    state.plan[day].groups.forEach((group) => {
      counts[muscleFamily(group.muscle)] += group.exercises.length;
    });
  }
  state.log.filter((entry) => entry.day === day).forEach((entry) => counts[muscleFamily(entry.muscle)] += 1);
  return counts;
}

function activeMusclesForToday() {
  const day = todaysWorkout();
  const active = new Set();
  if (day !== "Rest / Prep" && state.plan[day]) {
    state.plan[day].groups.forEach((group) => active.add(muscleFamily(group.muscle)));
  }
  state.log.filter((entry) => entry.day === day).forEach((entry) => active.add(muscleFamily(entry.muscle)));
  return active;
}

function workoutDayResultCard(day) {
  const plan = state.plan[day];
  const logs = state.log.filter((entry) => entry.day === day);
  const latest = logs[0]?.timestamp;
  const status = logs.some((entry) => dateKey(new Date(entry.timestamp)) === dateKey(new Date())) ? "Updated Today" : logs.length ? "Ready" : "No Data Yet";
  const muscles = plan.groups.map((group) => group.muscle).slice(0, 3).join(", ");
  const exercises = plan.groups.flatMap((group) => group.exercises.map((item) => item.name)).slice(0, 3).join(", ");
  return `<article class="result-day-card">
    <div class="panel-title"><h3>${escapeHtml(day)}</h3><span class="pill">${status}</span></div>
    <p class="muted">${escapeHtml(muscles)}</p>
    <strong>${escapeHtml(exercises)}</strong>
    <span class="muted">Last updated: ${latest ? formatDateTime(latest) : "No changes yet"}</span>
    <button class="secondary-button" data-open-plan="${escapeAttr(day)}">Open ${escapeHtml(day.replace(" Day", ""))} Plan</button>
  </article>`;
}

function renderResultsStreak() {
  const level = streakLevel(state.streak.current);
  return `<div class="results-streak">
    <div class="flame ${level.className}"><span></span></div>
    <div><div class="streak-count">${state.streak.current}</div><p class="muted">Weekday streak</p></div>
    <div class="progress-bar" style="--value:${level.progress}%"><span></span></div>
    <p class="muted">0 spark, 1-2 purple flame, 3-4 regular, 5-9 big fire, 10-19 blue/purple, 20-49 dragon fire, 50+ legendary inferno.</p>
  </div>`;
}

function renderMilestones() {
  syncCrystalUnlocks(false);
  const milestones = milestoneDefinitions();
  const completed = milestones.filter((item) => item.unlocked).length;
  const totalCrystals = crystalTotal();
  const possible = totalPossibleCrystals();
  const level = accountLevel();
  $("milestonesPage").innerHTML = `
    <section class="panel milestone-hero">
      <div class="panel-title">
        <div><h3>Crystal Account System</h3><span class="muted">Complete exercise goals to earn purple crystals and raise your account level.</span></div>
        <span class="pill">${completed} / ${milestones.length} complete</span>
      </div>
      <div class="crystal-summary">
        ${accountBadge(level)}
        <div><strong>LVL ${level}</strong><span>${totalCrystals} / ${possible} crystals earned</span></div>
        <div><strong>${crystalsToNextLevel()}</strong><span>crystals to next level</span></div>
        <div><strong>${completed}</strong><span>unlocked / ${milestones.length - completed} locked</span></div>
      </div>
      <div class="progress-bar" style="--value:${accountProgress(level)}%"><span></span></div>
    </section>
    <div class="milestone-tabs">${["All", "Push", "Pull", "Legs", "Core", "Elite Goals"].map((cat) => `<button class="filter-button ${cat === (state.results.milestoneCategory || "All") ? "active" : ""}" onclick="setMilestoneCategory('${cat}')">${cat}</button>`).join("")}</div>
    <section class="milestone-grid">
      ${milestones.filter((item) => milestoneMatchesCategory(item, state.results.milestoneCategory || "All")).map(milestoneCard).join("")}
    </section>
  `;
  document.querySelectorAll("[data-milestone-goal]").forEach((input) => input.addEventListener("change", () => {
    state.results.milestoneGoals = readMilestoneGoalInputs();
    saveResults(state.results);
    renderMilestones();
    renderAccountStrip();
  }));
}

function saveMilestonesFromInputs() {
  state.results.milestoneGoals = readMilestoneGoalInputs();
  state.results.savedAt = new Date().toISOString();
  saveResults(state.results);
  syncCrystalUnlocks(true);
  renderMilestones();
  renderAccountStrip();
  showToast("Milestones saved");
}

function milestoneDefinitions() {
  const savedGoals = state.results.milestoneGoals || {};
  return milestoneCatalog().map((item) => {
    const goal = Number(savedGoals[item.id] || item.target);
    const current = currentValueForMilestone(item);
    const unlocked = Boolean(state.crystals.unlocked[item.id]);
    return { ...item, goal, current, unlocked, complete: unlocked || current >= goal, percent: Math.min(100, Math.round((current / goal) * 100)) || 0 };
  });
}

function milestoneCard(item) {
  return `<article class="milestone-card ${item.unlocked ? "complete" : ""} ${item.difficultyClass}">
    <div class="crystal ${item.unlocked ? "earned" : ""}"></div>
    <div>
      <div class="milestone-title"><h3>${escapeHtml(item.name)} ${item.goal}</h3><span class="pill">${item.reward} crystals</span></div>
      <p class="muted">Current: ${item.current || 0} ${item.unit} / Target: <input data-milestone-goal="${escapeAttr(item.id)}" type="number" value="${item.goal}"> ${item.unit}</p>
      <div class="progress-bar" style="--value:${item.percent}%"><span></span></div>
      <strong>${item.unlocked ? "Purple crystal earned" : `Purple crystal locked / ${item.percent}% complete`}</strong>
      <em class="difficulty ${item.difficultyClass}">${item.difficulty}</em>
    </div>
  </article>`;
}

function milestoneMatchesCategory(item, category) {
  if (category === "All") return true;
  if (category === "Elite Goals") return isEliteGoal(item);
  return item.category === category;
}

function readMilestoneGoalInputs() {
  const goals = { ...(state.results.milestoneGoals || {}) };
  document.querySelectorAll("[data-milestone-goal]").forEach((input) => goals[input.dataset.milestoneGoal] = Number(input.value || 0));
  return goals;
}

function setMilestoneCategory(category) {
  state.results.milestoneCategory = category;
  saveResults(state.results);
  renderMilestones();
}

function renderCrystalPreview() {
  const next = nextClosestMilestone();
  return `<div class="crystal-preview">
    <div class="crystal earned"></div>
    <div>
      <strong>${crystalTotal()} crystals</strong>
      <span class="muted">Account LVL ${accountLevel()}</span>
      <p class="muted">Next: ${next ? `${next.name} ${next.goal} (${next.percent}%)` : "All milestones earned"}</p>
    </div>
  </div>`;
}

function syncCrystalUnlocks(showCelebration) {
  const newly = [];
  milestoneCatalog().forEach((item) => {
    const current = currentValueForMilestone(item);
    if (current >= item.target && !state.crystals.unlocked[item.id]) {
      state.crystals.unlocked[item.id] = { earnedAt: new Date().toISOString(), reward: item.reward };
      newly.push(item);
    }
  });
  if (newly.length) {
    saveCrystals(state.crystals);
    if (showCelebration !== false) newly.forEach((item) => showToast(`Crystal earned: ${item.name} ${item.target} +${item.reward}`));
  }
}

function crystalTotal() {
  return Object.values(state.crystals.unlocked || {}).reduce((sum, item) => sum + Number(item.reward || 0), 0);
}

function totalPossibleCrystals() {
  return milestoneCatalog().reduce((sum, item) => sum + item.reward, 0);
}

function crystalCount() {
  return crystalTotal();
}

function accountLevel() {
  return levelFromCrystals(crystalTotal());
}

function nextLevelNeed(level) {
  return Math.max(0, crystalsForLevel(level + 1) - crystalTotal());
}

function accountProgress(level) {
  const realLevel = levelFromCrystals(crystalTotal());
  const currentFloor = crystalsForLevel(realLevel);
  const next = crystalsForLevel(realLevel + 1);
  return Math.min(100, Math.round(((crystalTotal() - currentFloor) / (next - currentFloor)) * 100));
}

function crystalsToNextLevel() {
  return Math.max(0, crystalsForLevel(levelFromCrystals(crystalTotal()) + 1) - crystalTotal());
}

function crystalsForLevel(level) {
  if (level <= 1) return 0;
  if (level === 2) return 10;
  if (level === 3) return 25;
  if (level === 4) return 45;
  if (level === 5) return 70;
  if (level === 6) return 100;
  let threshold = 100;
  for (let current = 6; current < level; current += 1) {
    threshold += Math.floor(35 + current * 12 + Math.pow(current, 1.35));
  }
  return threshold;
}

function levelFromCrystals(total) {
  let level = 1;
  while (total >= crystalsForLevel(level + 1)) level += 1;
  return level;
}

function accountBadge(level) {
  const tier = level >= 25 ? "ascended" : level >= 15 ? "mythic" : level >= 10 ? "legend" : level >= 6 ? "advanced" : level >= 3 ? "rising" : "base";
  return `<div class="ai-badge ${tier}">
    <div class="badge-spikes"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="badge-core"><span>BB</span></div>
    <div class="badge-wings"></div>
    <div class="badge-gem"></div>
  </div>`;
}

function renderBadgePreview() {
  const current = accountLevel();
  const tiers = [
    { level: 1, name: "Base", detail: "First crystal path" },
    { level: 3, name: "Rising", detail: "Early strength arc" },
    { level: 6, name: "Advanced", detail: "Sharper badge frame" },
    { level: 10, name: "Legend", detail: "Blue-purple crown" },
    { level: 15, name: "Mythic", detail: "Elite crystal badge" },
    { level: 25, name: "Ascended", detail: "Max aura form" }
  ];
  return `<div class="badge-preview upgraded">
    <div class="badge-showcase">
      <div>
        <span class="muted">Current badge</span>
        ${accountBadge(current)}
        <strong>LVL ${current}</strong>
      </div>
      <div class="badge-progress-copy">
        <strong>${crystalTotal()} crystals earned</strong>
        <span class="muted">${crystalsToNextLevel()} crystals to next level</span>
        <div class="progress-bar" style="--value:${accountProgress(current)}%"><span></span></div>
      </div>
    </div>
    <div class="badge-ladder">
      ${tiers.map((tier) => {
        const unlocked = current >= tier.level;
        const active = current >= tier.level && current < nextBadgeLevel(tiers, tier.level);
        return `<article class="badge-tier ${unlocked ? "unlocked" : "locked"} ${active ? "current" : ""}">
          <div class="badge-lock">${unlocked ? "UNLOCKED" : "LOCKED"}</div>
          ${accountBadge(tier.level)}
          <div>
            <strong>LVL ${tier.level} ${escapeHtml(tier.name)}</strong>
            <span>${escapeHtml(tier.detail)}</span>
          </div>
        </article>`;
      }).join("")}
    </div>
  </div>`;
}

function nextBadgeLevel(tiers, level) {
  const next = tiers.find((tier) => tier.level > level);
  return next ? next.level : Infinity;
}

function nextClosestMilestone() {
  return milestoneDefinitions().filter((item) => !item.unlocked).sort((a, b) => b.percent - a.percent)[0];
}

function currentValueForMilestone(item) {
  return item.metric === "reps" ? bestRepsFor(item.exercise) : bestWeightFor(item.exercise);
}

function bestRepsFor(name) {
  const found = allExercises().filter((item) => item.exercise.name.toLowerCase().includes(name.toLowerCase()));
  const reps = found.map((item) => parseNumber(item.exercise.reps)).filter(Boolean);
  state.log.filter((entry) => entry.exerciseName.toLowerCase().includes(name.toLowerCase()) && entry.field === "reps").forEach((entry) => reps.push(parseNumber(entry.newValue)));
  return reps.length ? Math.max(...reps) : 0;
}

function m(category, exercise, target, reward, difficulty, unit = state.settings?.weightUnit || "lb", metric = "weight") {
  return {
    id: `${category}-${exercise}-${target}-${unit}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    category,
    exercise,
    name: exercise,
    target,
    reward,
    difficulty,
    difficultyClass: difficulty.toLowerCase().replace(/\s+/g, "-"),
    unit,
    metric
  };
}

function milestoneCatalog() {
  const list = [
    ...series("Push", "Flat Bench", [[135,1,"Easy"],[155,2,"Medium"],[185,4,"Hard"],[205,6,"Very Hard"],[225,8,"Elite"],[245,10,"Elite"],[275,15,"Legendary"],[315,25,"Legendary"]]),
    ...series("Push", "Incline Bench", [[115,1,"Easy"],[135,2,"Medium"],[155,4,"Hard"],[185,7,"Very Hard"],[205,10,"Elite"],[225,15,"Legendary"]]),
    ...series("Push", "Pec Deck", [[80,1,"Easy"],[100,2,"Medium"],[120,4,"Hard"],[140,7,"Very Hard"],[160,10,"Elite"]]),
    ...series("Push", "Seated Military Press", [[75,1,"Easy"],[95,2,"Medium"],[115,4,"Hard"],[135,7,"Very Hard"],[155,10,"Elite"],[185,15,"Legendary"]]),
    ...series("Push", "Cable Lateral Raises", [[15,1,"Easy"],[20,2,"Medium"],[25,4,"Hard"],[30,6,"Very Hard"],[35,9,"Elite"],[40,12,"Legendary"]]),
    ...series("Push", "Overhead Tricep Extensions", [[50,1,"Easy"],[70,2,"Medium"],[90,4,"Hard"],[110,7,"Very Hard"],[130,10,"Elite"],[150,15,"Legendary"]]),
    ...series("Push", "Single Arm Push Downs", [[20,1,"Easy"],[30,2,"Medium"],[40,4,"Hard"],[50,7,"Very Hard"],[60,10,"Elite"],[70,15,"Legendary"]]),
    ...series("Pull", "Chest Supported Rows", [[135,1,"Easy"],[155,2,"Medium"],[180,4,"Hard"],[200,6,"Very Hard"],[225,8,"Elite"],[250,12,"Elite"],[275,15,"Legendary"]]),
    ...series("Pull", "Lat Pull Down", [[120,1,"Easy"],[140,2,"Medium"],[160,3,"Hard"],[180,5,"Very Hard"],[200,7,"Elite"],[220,10,"Elite"],[250,15,"Legendary"]]),
    ...series("Pull", "Rear Delt Cross Cable/Pec Deck", [[40,1,"Easy"],[55,2,"Medium"],[70,4,"Hard"],[85,7,"Very Hard"],[100,10,"Elite"]]),
    ...series("Pull", "Preacher Curl Machine", [[50,1,"Easy"],[70,2,"Medium"],[90,4,"Hard"],[110,7,"Very Hard"],[130,10,"Elite"],[150,15,"Legendary"]]),
    ...series("Pull", "Incline Bicep Curls", [[25,1,"Easy"],[30,2,"Medium"],[35,4,"Hard"],[40,7,"Very Hard"],[50,10,"Elite"]]),
    ...series("Pull", "Rope Hammer Curls", [[40,1,"Easy"],[50,2,"Medium"],[60,4,"Hard"],[70,6,"Very Hard"],[80,9,"Elite"],[90,12,"Elite"],[100,15,"Legendary"]]),
    ...series("Pull", "Forearm Cable Curls", [[30,1,"Easy"],[40,2,"Medium"],[50,4,"Hard"],[60,7,"Very Hard"],[75,10,"Elite"]]),
    ...series("Pull", "Reverse Forearm Curls", [[20,1,"Easy"],[30,2,"Medium"],[40,4,"Hard"],[50,7,"Very Hard"],[60,10,"Elite"]]),
    ...series("Legs", "Leg Press", [[315,1,"Easy"],[405,3,"Medium"],[500,5,"Hard"],[585,8,"Very Hard"],[675,12,"Elite"],[765,18,"Legendary"],[900,25,"Legendary"]]),
    ...series("Legs", "Leg Extension", [[100,1,"Easy"],[130,2,"Medium"],[150,3,"Hard"],[180,5,"Very Hard"],[200,8,"Elite"],[230,12,"Elite"],[250,15,"Legendary"]]),
    ...series("Legs", "Leg Curl", [[80,1,"Easy"],[100,2,"Medium"],[120,4,"Hard"],[140,6,"Very Hard"],[160,9,"Elite"],[180,12,"Elite"],[200,15,"Legendary"]]),
    ...series("Legs", "Calf Raises", [[180,1,"Easy"],[225,2,"Medium"],[275,4,"Hard"],[315,7,"Very Hard"],[405,12,"Elite"]]),
    ...series("Legs", "Abductors", [[80,1,"Easy"],[100,2,"Medium"],[120,4,"Hard"],[140,7,"Very Hard"],[160,10,"Elite"]]),
    ...series("Legs", "Adductors", [[80,1,"Easy"],[100,2,"Medium"],[120,4,"Hard"],[140,7,"Very Hard"],[160,10,"Elite"]]),
    ...series("Core", "Weighted Decline Sit Ups", [[25,1,"Easy"],[45,3,"Medium"],[70,6,"Hard"],[90,10,"Elite"],[100,15,"Legendary"]]),
    ...series("Core", "Cable Crunches", [[100,1,"Easy"],[130,3,"Medium"],[160,6,"Hard"],[190,10,"Elite"],[220,15,"Legendary"]]),
    ...series("Core", "Leg Raises", [[10,1,"Easy"],[15,3,"Medium"],[20,6,"Hard"],[25,10,"Elite"],[30,15,"Legendary"]], "clean reps", "reps"),
    ...series("Core", "Ab Sliders", [[10,1,"Easy"],[15,3,"Medium"],[20,6,"Hard"],[25,10,"Elite"],[30,15,"Legendary"]], "clean reps", "reps")
  ];
  return list;
}

function isEliteGoal(item) {
  const eliteNames = new Set(["flat-bench-225", "flat-bench-275", "flat-bench-315", "leg-press-675", "leg-press-900", "seated-military-press-185", "lat-pull-down-250", "chest-supported-rows-275", "weighted-decline-sit-ups-100", "cable-crunches-220"]);
  return eliteNames.has(`${item.exercise}-${item.target}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
}

function series(category, exercise, rows, unit = state.settings?.weightUnit || "lb", metric = "weight") {
  return rows.map(([target, reward, difficulty]) => m(category, exercise, target, reward, difficulty, unit, metric));
}

function renderFatigue() {
  const groups = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core"];
  return groups.map((group) => {
    const recent = state.log.filter((entry) => muscleFamily(entry.muscle) === group && daysAgo(entry.timestamp) <= 2).length;
    const status = recent >= 4 ? "Fatigued" : recent >= 1 ? "Moderate" : "Fresh";
    return `<div class="fatigue-card ${status.toLowerCase()}"><strong>${escapeHtml(group)}</strong><span>${status}</span><em>${recent} recent logs</em></div>`;
  }).join("") || emptyState("No fatigue data yet.", "Update exercises to track recovery.", "", "");
}

function renderIntensityGauge() {
  const day = todaysWorkout();
  const exercises = day === "Rest / Prep" ? [] : state.plan[day].groups.flatMap((group) => group.exercises);
  const editCount = state.log.filter((entry) => dateKey(new Date(entry.timestamp)) === dateKey(new Date())).length;
  const score = Math.min(100, Math.round(exercises.reduce((sum, item) => sum + parseNumber(item.sets) * Math.max(1, parseNumber(item.reps)) + parseNumber(item.weight) / 10, 0) + editCount * 8));
  const label = score >= 80 ? "Insane" : score >= 55 ? "Hard" : score >= 25 ? "Moderate" : "Light";
  return `<div class="intensity">
    <div class="gauge" style="--pct:${score}%"><span>${label}</span></div>
    <p class="muted">Based on today's plan, reps, weight, sets, and edits.</p>
  </div>`;
}

function renderUpgradeCards() {
  const changes = state.log.filter((entry) => (entry.field === "weight" || entry.field === "reps") && parseNumber(entry.oldValue) !== parseNumber(entry.newValue)).slice(0, 8);
  if (!changes.length) return emptyState("No lift upgrades yet.", "Save a weight or reps change to generate upgrade cards.", "Open Workouts", "workouts");
  return changes.map((entry) => {
    const diff = parseNumber(entry.newValue) - parseNumber(entry.oldValue);
    return `<article class="upgrade-card ${diff >= 0 ? "positive" : "negative"}">
      <span class="pill">${escapeHtml(entry.day)}</span>
      <h3>${escapeHtml(entry.exerciseName)}</h3>
      <div><span>Old</span><strong>${escapeHtml(entry.oldValue || "-")}</strong></div>
      <div><span>Now</span><strong>${escapeHtml(entry.newValue || "-")}</strong></div>
      <em>${diff >= 0 ? "+" : ""}${diff}</em>
    </article>`;
  }).join("");
}

function loggedDaysThisWeek() {
  const start = startOfWeek(new Date());
  return new Set(state.log.filter((entry) => new Date(entry.timestamp) >= start).map((entry) => entry.day));
}

function muscleVolume() {
  const counts = { Chest: 0, Back: 0, Shoulders: 0, Arms: 0, Legs: 0, Core: 0 };
  state.log.forEach((entry) => counts[muscleFamily(entry.muscle)] = (counts[muscleFamily(entry.muscle)] || 0) + 1);
  return counts;
}

function muscleFamily(muscle) {
  const value = String(muscle || "");
  if (/chest/i.test(value)) return "Chest";
  if (/quad|leg|calf|femoris|abductor|adductor/i.test(value)) return "Legs";
  if (/shoulder|delt/i.test(value)) return "Shoulders";
  if (/bicep|tricep|arm|forearm|curl|push\s*down/i.test(value)) return "Arms";
  if (/back|row|lat/i.test(value)) return "Back";
  if (/core|ab|crunch|raise|slider|sit\s*up/i.test(value)) return "Core";
  return "Core";
}

function bestWeightFor(name) {
  const found = allExercises().filter((item) => item.exercise.name.toLowerCase().includes(name.toLowerCase()));
  const weights = found.map((item) => parseNumber(item.exercise.weight)).filter(Boolean);
  state.log.filter((entry) => entry.exerciseName.toLowerCase().includes(name.toLowerCase()) && entry.field === "weight").forEach((entry) => weights.push(parseNumber(entry.newValue)));
  return weights.length ? Math.max(...weights) : 0;
}

function strengthRank(weight) {
  if (weight >= 315) return "Elite";
  if (weight >= 225) return "Beast Mode";
  if (weight >= 185) return "Gold";
  if (weight >= 135) return "Silver";
  if (weight >= 95) return "Bronze";
  if (weight > 0) return "Iron";
  return "Beginner";
}

function daysAgo(timestamp) {
  return (Date.now() - new Date(timestamp).getTime()) / 86400000;
}

function startOfWeek(date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  result.setDate(result.getDate() - result.getDay() + 1);
  return result;
}

function filteredLogs() {
  if (state.logFilter === "All") return state.log;
  if (state.logFilter === "Improvements") return state.log.filter((entry) => entry.changeType === "Improvement");
  if (state.logFilter === "Decreases") return state.log.filter((entry) => entry.changeType === "Decrease");
  if (state.logFilter === "Edits") return state.log.filter((entry) => entry.changeType === "Edit");
  return state.log.filter((entry) => entry.day === state.logFilter);
}

function logCard(entry) {
  const className = entry.changeType === "Improvement" ? "positive" : entry.changeType === "Decrease" ? "negative" : "";
  return `
    <article class="log-card">
      <div class="log-top">
        <div>
          <h3>${escapeHtml(entry.exerciseName)}</h3>
          <span class="muted">${formatDateTime(entry.timestamp)} / ${escapeHtml(entry.day)} / ${escapeHtml(entry.muscle)}</span>
        </div>
        <span class="pill ${className}">${escapeHtml(entry.changeType)}</span>
      </div>
      <p><strong>${escapeHtml(labelize(entry.field))}</strong> changed from <strong>${escapeHtml(entry.oldValue || "-")}</strong> to <strong>${escapeHtml(entry.newValue || "-")}</strong>.</p>
      ${entry.notes ? `<p class="muted">${escapeHtml(entry.notes)}</p>` : ""}
      <button class="danger-button" data-delete-log="${escapeAttr(entry.id)}" type="button">Delete</button>
    </article>
  `;
}

function deleteLogEntry(id) {
  state.log = state.log.filter((entry) => entry.id !== id);
  saveWorkoutLog(state.log);
  renderAll();
  showToast("Log entry deleted");
}

function renderPerformance() {
  const performance = buildPerformance();
  $("performanceGrid").innerHTML = performance.map((item) => `
    <article class="performance-card">
      <div class="performance-top">
        <div>
          <h3>${escapeHtml(item.name)}</h3>
          <span class="muted">${escapeHtml(item.day)} / ${escapeHtml(item.muscle)}</span>
        </div>
        <span class="pill ${item.lastType === "Improvement" ? "positive" : item.lastType === "Decrease" ? "negative" : ""}">${escapeHtml(item.lastType || "Current")}</span>
      </div>
      <div class="mini-grid">
        ${miniMetric("Latest weight", item.latestWeight || "-")}
        ${miniMetric("Latest reps", item.latestReps || "-")}
        ${miniMetric("Best weight", item.bestWeight || "-")}
        ${miniMetric("Best reps", item.bestReps || "-")}
      </div>
      <p class="muted">Last change: ${escapeHtml(item.lastChange || "No logged changes yet")}</p>
    </article>
  `).join("") || emptyState("No performance data yet.", "Update an exercise to create performance history.", "Open Workouts", "workouts");
}

function buildPerformance() {
  return allExercises().map((item) => {
    const logs = state.log.filter((entry) => entry.exerciseId === item.exercise.id || entry.exerciseName === item.exercise.name);
    const weightValues = [item.exercise.weight, ...logs.filter((entry) => entry.field === "weight").map((entry) => entry.newValue)].map(parseNumber).filter((value) => value > 0);
    const repValues = [item.exercise.reps, ...logs.filter((entry) => entry.field === "reps").map((entry) => entry.newValue)].map(parseNumber).filter((value) => value > 0);
    const latest = logs[0];
    return {
      name: item.exercise.name,
      day: item.day,
      muscle: item.muscle,
      latestWeight: item.exercise.weight ? `${item.exercise.weight} ${state.settings.weightUnit}` : "",
      latestReps: item.exercise.reps,
      bestWeight: weightValues.length ? `${Math.max(...weightValues)} ${state.settings.weightUnit}` : "",
      bestReps: repValues.length ? Math.max(...repValues) : "",
      lastChange: latest ? `${labelize(latest.field)} ${latest.oldValue || "-"} to ${latest.newValue || "-"}` : "",
      lastType: latest?.changeType || ""
    };
  });
}

function renderSettings() {
  $("darkModeToggle").checked = state.settings.darkMode !== false;
  $("weightUnit").value = state.settings.weightUnit || "lb";
  const selectedDay = DAYS.includes(state.settings.currentWorkoutDay) || state.settings.currentWorkoutDay === "Rest / Prep" ? state.settings.currentWorkoutDay : "auto";
  state.settings.currentWorkoutDay = selectedDay;
  $("currentWorkoutDay").value = selectedDay;
  $("appTitle").value = state.settings.appTitle || "BE BETTER";
}

function saveSettingsFromForm() {
  state.settings.darkMode = $("darkModeToggle").checked;
  state.settings.weightUnit = $("weightUnit").value;
  state.settings.currentWorkoutDay = $("currentWorkoutDay").value;
  state.settings.appTitle = $("appTitle").value.trim() || "BE BETTER";
  saveSettings(state.settings);
  applyTheme();
  renderAll();
  showSettingsToast("Settings saved");
}

function applyTheme() {
  document.body.classList.toggle("dark-mode", state.settings.darkMode !== false);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", state.settings.darkMode !== false ? "#12091f" : "#f3effb");
}

function openPlan(day) {
  if (day === "Rest / Prep") return showToast("Rest / Prep has no required plan");
  state.activeDay = day;
  showPage("workouts");
  renderWorkoutTabs();
  renderWorkoutPlan();
}

function bindSplitButtons() {
  document.querySelectorAll("[data-open-plan]").forEach((button) => button.addEventListener("click", () => openPlan(button.dataset.openPlan)));
}

function todaysWorkout() {
  if (state.settings.currentWorkoutDay && state.settings.currentWorkoutDay !== "auto") return state.settings.currentWorkoutDay;
  return autoWorkoutForToday();
}

function autoWorkoutForToday() {
  const day = new Date().getDay();
  if (day === 1 || day === 4) return "Push Day";
  if (day === 2 || day === 5) return "Pull Day";
  if (day === 3) return "Leg Day";
  if (day === 6) return "Core";
  return "Rest / Prep";
}

function nextWorkout() {
  const cycle = ["Push Day", "Pull Day", "Leg Day", "Push Day", "Pull Day", "Core", "Rest / Prep"];
  const index = cycle.indexOf(todaysWorkout());
  return index >= 0 ? cycle[(index + 1) % cycle.length] : autoWorkoutForToday();
}

function todayMotivation(day) {
  const lines = {
    "Push Day": "Press with control. Finish stronger than you started.",
    "Pull Day": "Own every rep. Build the back and arms.",
    "Leg Day": "Move with intent. Earn the foundation.",
    "Core": "Brace, breathe, and sharpen the engine.",
    "Rest / Prep": "Recovery is part of the plan."
  };
  return lines[day] || "Show up and move the number forward.";
}

function updateWeekdayStreak() {
  const now = new Date();
  const today = dateKey(now);
  if (state.streak.lastOpenDate === today) return;
  state.streak.lastOpenDate = today;
  if (!isWeekday(now)) {
    saveStreak(state.streak);
    return;
  }
  if (!state.streak.lastCountedDate) {
    state.streak.current = 1;
  } else {
    const previous = parseDateKey(state.streak.lastCountedDate);
    state.streak.current = dateKey(nextWeekday(previous)) === today ? state.streak.current + 1 : 1;
  }
  state.streak.lastCountedDate = today;
  state.streak.best = Math.max(state.streak.best || 0, state.streak.current);
  saveStreak(state.streak);
}

function streakLevel(days) {
  const milestones = [1, 5, 10, 20, 30];
  const next = milestones.find((item) => days < item) || 40;
  const prev = milestones.filter((item) => item <= days).pop() || 0;
  const progress = Math.min(100, Math.round(((days - prev) / (next - prev)) * 100));
  if (days >= 30) return { label: "Elite flame", className: "elite", progress: 100 };
  if (days >= 20) return { label: "Electric flame", className: "electric", progress };
  if (days >= 10) return { label: "Blue purple flame", className: "blue", progress };
  if (days >= 5) return { label: "Strong purple flame", className: "strong", progress };
  if (days >= 1) return { label: "Purple flame", className: "purple", progress };
  return { label: "Dim flame", className: "dim", progress: 0 };
}

function isWeekday(date) {
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function nextWeekday(date) {
  const next = new Date(date);
  do {
    next.setDate(next.getDate() + 1);
  } while (!isWeekday(next));
  return next;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function parseDateKey(value) {
  return new Date(`${value}T00:00:00`);
}

function createDefaultPlan() {
  return {
    "Push Day": {
      schedule: "Monday, Thursday",
      groups: [
        { muscle: "Chest", exercises: [exercise("Flat Bench", "3W, 2xF"), exercise("Incline Bench (4)", "2xF"), exercise("Pec Deck (2)", "2xF")] },
        { muscle: "Triceps", exercises: [exercise("Overhead Tricep Extensions", "2xF"), exercise("Single Arm Push Downs", "2xF")] },
        { muscle: "Shoulders", exercises: [exercise("Cable Lateral Raises", "1W, 2xF"), exercise("Seated Military Press (7)", "1W, 2xF")] }
      ]
    },
    "Pull Day": {
      schedule: "Tuesday, Friday",
      groups: [
        { muscle: "Back", exercises: [exercise("Chest Supported Rows", "1W, 2xF"), exercise("Lat Pull Down", "1W, 2xF"), exercise("Rear Delt Cross Cable/Pec Deck", "1W, 2xF")] },
        { muscle: "Biceps", exercises: [exercise("Preacher Curl Machine", "1W, 2xF"), exercise("Incline Bicep Curls (6)", "2xF"), exercise("Rope Hammer Curls", "2xF")] },
        { muscle: "Forearms", exercises: [exercise("Forearm Cable Curls", "2xF"), exercise("Reverse Forearm Curls", "2xF")] }
      ]
    },
    "Leg Day": {
      schedule: "Wednesday",
      groups: [
        { muscle: "Quads", exercises: [exercise("Leg Press Free Weight", "2/3W, 2xF"), exercise("Leg Extension", "1W, 2xF")] },
        { muscle: "Biceps Femoris", exercises: [exercise("Leg Curl", "1W, 2xF")] },
        { muscle: "Calves", exercises: [exercise("Calf Raises on the Leg Press Free Weight", "2xF")] },
        { muscle: "Optional Every Other Leg Day", exercises: [exercise("Abductors", "1W, 2xF"), exercise("Adductors", "1W, 2xF")] }
      ]
    },
    "Core": {
      schedule: "Saturday optional / at least 2 days a week",
      groups: [
        { muscle: "Upper Abs Options", exercises: [exercise("Weighted Decline Sit Ups", "2xF"), exercise("Cable Crunches", "2xF")] },
        { muscle: "Lower Abs Options", exercises: [exercise("Leg Raises", "2xF"), exercise("Ab Sliders", "2xF")] }
      ]
    }
  };
}

function exercise(name, sets, weight = "", reps = "", notes = "") {
  return { id: uid(), name, weight, reps, sets, notes };
}

function allExercises() {
  return DAYS.flatMap((day) => state.plan[day].groups.flatMap((group) => group.exercises.map((item) => ({ day, muscle: group.muscle, exercise: item }))));
}

function findExercise(id) {
  return allExercises().find((item) => item.exercise.id === id);
}

function countDayExercises(day) {
  return state.plan[day]?.groups.reduce((sum, group) => sum + group.exercises.length, 0) || 0;
}

function miniMetric(label, value) {
  return `<div class="metric-card"><p class="stat-label">${escapeHtml(label)}</p><div class="stat-value">${escapeHtml(String(value || "-"))}</div></div>`;
}

function emptyState(title, detail, action, page) {
  return `<div class="empty-state"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(detail)}</span>${action ? `<button class="secondary-button" onclick="showPage('${escapeAttr(page)}')" type="button">${escapeHtml(action)}</button>` : ""}</div>`;
}

function parseNumber(value) {
  return Number(String(value || "").replace(/[^0-9.]/g, "")) || 0;
}

function labelize(value) {
  return String(value || "").replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
}

function formatDateTime(value) {
  return new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 1600);
}

function showSettingsToast(message) {
  $("settingsToast").textContent = message;
  setTimeout(() => $("settingsToast").textContent = "", 1800);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#039;" }[char]));
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}

// Future Firebase can replace these localStorage functions without changing the UI logic.
// Suggested later paths:
// users/{userId}/workoutPlan/current
// users/{userId}/workoutLogs/{logId}
// users/{userId}/settings/current
// users/{userId}/streak/current
function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function loadWorkoutPlan() {
  return mergePlan(readJson(STORAGE.plan, null));
}

function saveWorkoutPlan(plan) {
  writeJson(STORAGE.plan, plan);
}

function loadWorkoutLog() {
  return readJson(STORAGE.log, []);
}

function saveWorkoutLog(log) {
  writeJson(STORAGE.log, log);
}

function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...readJson(STORAGE.settings, {}) };
}

function saveSettings(settings) {
  writeJson(STORAGE.settings, settings);
}

function loadStreak() {
  return { ...DEFAULT_STREAK, ...readJson(STORAGE.streak, {}) };
}

function saveStreak(streak) {
  writeJson(STORAGE.streak, streak);
}

function loadAccount() {
  return {};
}

function saveAccount(account) {
  writeJson(STORAGE.account, account);
}

function loadCrystals() {
  return { unlocked: {}, ...readJson(STORAGE.crystals, {}) };
}

function saveCrystals(crystals) {
  writeJson(STORAGE.crystals, crystals);
}

function loadResults() {
  return { rings: {}, ...readJson(STORAGE.results, {}) };
}

function saveResults(results) {
  writeJson(STORAGE.results, results);
}

function savePerformance(performance) {
  writeJson(STORAGE.performance, performance);
}

function persistPlanAndLog() {
  saveWorkoutPlan(state.plan);
  saveWorkoutLog(state.log);
}

function mergePlan(saved) {
  const next = JSON.parse(JSON.stringify(DEFAULT_PLAN));
  if (!saved) return next;
  DAYS.forEach((day) => {
    if (saved[day]) next[day] = saved[day];
  });
  ensureExerciseIds(next);
  return next;
}

function ensureExerciseIds(plan) {
  DAYS.forEach((day) => {
    plan[day]?.groups.forEach((group) => {
      group.exercises.forEach((item) => {
        if (!item.id) item.id = uid();
      });
    });
  });
}

window.showPage = showPage;
window.selectWorkoutDay = selectWorkoutDay;
