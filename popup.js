"use strict";
const enabled = document.querySelector("#enabled");
const questions = document.querySelector("#questions");
const status = document.querySelector("#status");
const revealQuestions = document.querySelector("#reveal-questions");

revealQuestions.addEventListener("click", async () => {
  revealQuestions.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab");
    const result = await chrome.tabs.sendMessage(tab.id, { type: "reveal-question-scores" });
    if (!Number.isInteger(result?.count) || result.count < 0) throw new Error("Invalid response");
    status.textContent = result.count
      ? `Revealed ${result.count} question score${result.count === 1 ? "" : "s"}. Total score unchanged.`
      : "No hidden question scores on this page.";
  } catch {
    status.textContent = "Open a Gradescope or Pensieve submission and refresh it, then try again.";
  } finally {
    revealQuestions.disabled = false;
  }
});

chrome.storage.local.get({ enabled: true, hideQuestionScores: true }).then(settings => {
  enabled.checked = settings.enabled !== false;
  questions.checked = settings.hideQuestionScores !== false;
  enabled.disabled = false;
  questions.disabled = !enabled.checked;
  status.textContent = enabled.checked ? "Saved on this browser for Gradescope and Pensieve." : "Score hider is off. All scores are visible.";
}).catch(() => {
  status.textContent = "Couldn't load the setting. Close and reopen this popup.";
});

for (const [checkbox, key] of [[enabled, "enabled"], [questions, "hideQuestionScores"]]) {
 checkbox.addEventListener("change", async () => {
  enabled.disabled = questions.disabled = true;
  try {
    await chrome.storage.local.set({ [key]: checkbox.checked });
    status.textContent = key === "enabled"
      ? (enabled.checked ? "Score hider is on." : "Score hider is off. All scores are visible.")
      : (questions.checked ? "Question scores are now hidden." : "Question scores are now visible.");
  } catch {
    checkbox.checked = !checkbox.checked;
    status.textContent = "Couldn't save. Please try again.";
  } finally {
    enabled.disabled = false;
    questions.disabled = !enabled.checked;
  }
});
}
