(() => {
  "use strict";
  const selector = [
    ".submissionStatus--score", ".submissionStatus--graded",
    ".submissionOutline--score", ".submissionOutline--totalScore",
    ".submissionOutlineHeader--totalPoints", ".submissionOutlineQuestion--weightAndScore",
    ".questionHeader--score", ".score", ".total-score", "[data-score]",
    '[class$="--score"]', '[class$="--totalScore"]'
  ].join(",");
  const tracked = new Map();
  const isPensieve = typeof findPensieveScores === "function";
  let activePath = location.pathname;
  const questionSelector = ".submissionOutlineQuestion--weightAndScore, .submissionOutlineQuestion--score, .submissionOutline--score, .questionHeader--score";
  let hideQuestionScores = true;
  let enabled = true;

  function setRevealed(entry, revealed) {
    entry.content.toggleAttribute("data-gsh-hidden", !revealed);
    entry.button.hidden = revealed;
    entry.hideButton.hidden = !revealed || entry.disabled;
  }

  function hidingDisabled(question) {
    return !enabled || (question && !hideQuestionScores);
  }

  function conceal(element, question = !!element.closest(questionSelector)) {
    if (tracked.has(element) || element.closest("input, textarea, select, [contenteditable=true]")) return;
    const toggle = element.closest("button");
    if (toggle && !isPensieve) return;
    if (!isPensieve && element.parentElement?.closest(selector + ", [data-gsh-hidden]")) return;

    // Keep table cells in their layout and conceal only their contents.
    let content = element;
    if (element.matches("td, th")) {
      content = document.createElement("span");
      content.setAttribute("data-gsh-content", "");
      content.append(...element.childNodes);
      element.append(content);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gsh-reveal";
    button.textContent = "Click to reveal";
    button.setAttribute("aria-label", "Reveal hidden score");
    const hideButton = document.createElement("button");
    hideButton.type = "button";
    hideButton.className = "gsh-hide";
    hideButton.textContent = "Hide again";
    hideButton.setAttribute("aria-label", "Hide score again");
    const disabled = hidingDisabled(question);
    const entry = { content, button, hideButton, text: content.textContent, question, disabled };
    tracked.set(element, entry);
    setRevealed(entry, disabled);
    element.setAttribute("data-gsh-ready", "");
    // Keep controls outside Pensieve's clickable question heading.
    if (toggle) {
      toggle.after(button, hideButton);
    } else {
      content.before(button);
      content.after(hideButton);
    }
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      setRevealed(entry, true);
      hideButton.focus({ preventScroll: true });
    });
    hideButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      setRevealed(entry, false);
      button.focus({ preventScroll: true });
    });
  }

  function scan() {
    const scores = isPensieve ? findPensieveScores() : null;
    const changedPage = isPensieve && location.pathname !== activePath;
    activePath = location.pathname;
    for (const [element, entry] of tracked) {
      if (!element.isConnected || !entry.content.isConnected || !entry.button.isConnected ||
          !entry.hideButton.isConnected || (scores && !scores.has(element))) {
        entry.button.remove();
        entry.hideButton.remove();
        entry.content.removeAttribute("data-gsh-hidden");
        element.removeAttribute("data-gsh-ready");
        tracked.delete(element);
        continue;
      }
      const question = scores ? scores.get(element) : !!element.closest(questionSelector);
      const disabled = hidingDisabled(question);
      if (changedPage || entry.question !== question || entry.disabled !== disabled || entry.text !== entry.content.textContent) {
        entry.question = question;
        entry.text = entry.content.textContent;
        entry.disabled = disabled;
        setRevealed(entry, disabled);
      }
    }
    if (scores) {
      for (const [element, question] of scores) conceal(element, question);
      return;
    }
    document.querySelectorAll(selector).forEach(element => conceal(element));
    // shortcut: unfamiliar layouts need a score/grade column header; add verified
    // selectors above when Gradescope introduces another score component.
    for (const table of document.querySelectorAll("table")) {
      const header = table.querySelector("thead tr") || table.rows[0];
      if (!header) continue;
      const columns = [...header.cells].flatMap((cell, index) =>
        /^(score|grade|total score|total grade)$/i.test(cell.textContent.trim()) ? [index] : []);
      for (const row of table.rows) {
        if (row === header) continue;
        for (const index of columns) {
          const cell = row.cells[index];
          if (cell && /\d/.test(cell.textContent) && !cell.querySelector(selector + ", .gsh-reveal")) conceal(cell);
        }
      }
    }
  }

  const observer = new MutationObserver(scan);
  observer.observe(document, { subtree: true, childList: true, characterData: true });
  scan();
  if (globalThis.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (sender.id !== chrome.runtime.id || message?.type !== "reveal-question-scores") return;
      scan();
      let count = 0;
      for (const entry of tracked.values()) {
        if (!entry.question || !entry.content.hasAttribute("data-gsh-hidden")) continue;
        setRevealed(entry, true);
        count++;
      }
      sendResponse({ count });
    });
  }
  if (globalThis.chrome?.storage) {
    const changedSettings = new Set();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || (!changes.hideQuestionScores && !changes.enabled)) return;
      if (changes.hideQuestionScores) {
        changedSettings.add("hideQuestionScores");
        hideQuestionScores = changes.hideQuestionScores.newValue !== false;
      }
      if (changes.enabled) {
        changedSettings.add("enabled");
        enabled = changes.enabled.newValue !== false;
      }
      scan();
    });
    chrome.storage.local.get({ enabled: true, hideQuestionScores: true }).then(settings => {
      if (!changedSettings.has("enabled")) enabled = settings.enabled !== false;
      if (!changedSettings.has("hideQuestionScores")) hideQuestionScores = settings.hideQuestionScores !== false;
      scan();
    }).catch(() => { /* Keep scores concealed if settings cannot be read. */ });
  }
})();
