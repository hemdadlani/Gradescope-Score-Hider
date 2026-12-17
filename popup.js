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

const controls = [...document.querySelectorAll("input")].map(input =>
  [input, input === questions ? "hideQuestionScores" : input.id]);

function updateControls() {
  for (const [input] of controls) input.disabled = input !== enabled && !enabled.checked;
  revealQuestions.disabled = !enabled.checked || !questions.checked;
}

chrome.storage.local.get(Object.fromEntries(controls.map(([, key]) => [key, true]))).then(settings => {
  for (const [input, key] of controls) input.checked = settings[key] !== false;
  updateControls();
  status.textContent = enabled.checked ? "Preferences saved on this browser." : "Score hider is off. All scores are visible.";
}).catch(() => {
  status.textContent = "Couldn't load preferences. Reopen this popup.";
});

for (const [checkbox, key] of controls) {
  checkbox.addEventListener("change", async () => {
    for (const [input] of controls) input.disabled = true;
    try {
      await chrome.storage.local.set({ [key]: checkbox.checked });
      if (checkbox === enabled) {
        status.textContent = enabled.checked ? "Score hider is on." : "Score hider is off. All scores are visible.";
      } else if (checkbox === questions) {
        status.textContent = questions.checked ? "Question scores are now hidden." : "Question scores are now visible.";
      } else {
        status.textContent = "Preferences saved on this browser.";
      }
    } catch {
      checkbox.checked = !checkbox.checked;
      status.textContent = "Couldn't save. Please try again.";
    } finally {
      updateControls();
    }
  });
}
