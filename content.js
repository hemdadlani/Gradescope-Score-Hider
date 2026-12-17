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
  const findScores = isPensieve ? findPensieveScores : globalThis.findCalCentralScores;
  const pageKey = () => location.pathname + (isPensieve ? "" : location.hash);
  let activePath = pageKey();
  const questionSelector = ".submissionOutlineQuestion--weightAndScore, .submissionOutlineQuestion--score, .submissionOutline--score, .questionHeader--score";
  const settings = {
    enabled: true, hideQuestionScores: true, hideGradescope: true,
    hidePensieve: true, hideGrades: true, hideGpa: true
  };

  function setRevealed(entry, revealed) {
    entry.content.toggleAttribute("data-gsh-hidden", !revealed);
    entry.button.hidden = revealed;
    entry.hideButton.hidden = !revealed || entry.disabled;
  }

  function hidingDisabled(kind) {
    if (!settings.enabled) return true;
    if (kind === "grade") return !settings.hideGrades;
    if (kind === "gpa") return !settings.hideGpa;
    const siteEnabled = isPensieve ? settings.hidePensieve : settings.hideGradescope;
    return !siteEnabled || (kind === true && !settings.hideQuestionScores);
  }

  function conceal(element, kind = !!element.closest(questionSelector)) {
    if (tracked.has(element) || element.closest("input, textarea, select, [contenteditable=true]")) return;
    const toggle = element.closest("button");
    if (toggle && !isPensieve) return;
    if (!findScores && element.parentElement?.closest(selector + ", [data-gsh-hidden]")) return;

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
    const disabled = hidingDisabled(kind);
    const entry = { content, button, hideButton, text: content.textContent, kind, disabled };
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
    const scores = findScores?.();
    const changedPage = scores && pageKey() !== activePath;
    activePath = pageKey();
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
      const kind = scores ? scores.get(element) : !!element.closest(questionSelector);
      const disabled = hidingDisabled(kind);
      if (changedPage || entry.kind !== kind || entry.disabled !== disabled || entry.text !== entry.content.textContent) {
        entry.kind = kind;
        entry.text = entry.content.textContent;
        entry.disabled = disabled;
        setRevealed(entry, disabled);
      }
    }
    if (scores) {
      for (const [element, kind] of scores) conceal(element, kind);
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
        if (entry.kind !== true || !entry.content.hasAttribute("data-gsh-hidden")) continue;
        setRevealed(entry, true);
        count++;
      }
      sendResponse({ count });
    });
  }
  if (globalThis.chrome?.storage) {
    const changedSettings = new Set();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      for (const key of Object.keys(settings)) {
        if (!changes[key]) continue;
        changedSettings.add(key);
        settings[key] = changes[key].newValue !== false;
      }
      scan();
    });
    chrome.storage.local.get({ ...settings }).then(saved => {
      for (const key of Object.keys(settings)) {
        if (!changedSettings.has(key)) settings[key] = saved[key] !== false;
      }
      scan();
    }).catch(() => { /* Keep scores concealed if settings cannot be read. */ });
  }
})();
