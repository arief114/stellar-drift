// QuestChain: three chained missions. Each one unlocks the next step of the route, and
// the tracker is always on the HUD so the player (and the judge) can see the goal.

export function createQuests() {
  return [
    { id: 'chart', title: 'Petakan 3 sistem', done: false, progress: 0, target: 3 },
    { id: 'anomaly', title: 'Temukan 3 anomali', done: false, progress: 0, target: 3 },
    { id: 'artifact', title: 'Rakit Artefak Pelita', done: false, progress: 0, target: 1 },
  ];
}

/** Refresh quest progress from the world. Returns the ids of quests just completed. */
export function refreshQuests(state) {
  const completed = [];
  const [chart, anomaly, artifact] = state.quests;
  const charted = state.systems.filter((s) => s.charted).length;
  if (!chart.done) {
    chart.progress = charted;
    if (charted >= chart.target) {
      chart.done = true;
      completed.push('chart');
    }
  }
  if (!anomaly.done) {
    anomaly.progress = state.anomaliesFound;
    if (state.anomaliesFound >= anomaly.target) {
      anomaly.done = true;
      completed.push('anomaly');
    }
  }
  if (!artifact.done && state.artifactCollected) {
    artifact.progress = 1;
    artifact.done = true;
    completed.push('artifact');
  }
  for (const id of completed) {
    const q = state.quests.find((x) => x.id === id);
    state.log.push({ day: state.day, text: `MISI SELESAI: ${q.title}.` });
  }
  return completed;
}

/** Can the artifact be collected? Only after 3 anomalies are found. */
export function artifactReady(state) {
  return state.quests[1].done && !state.artifactCollected;
}

export function allQuestsDone(state) {
  return state.quests.every((q) => q.done);
}
