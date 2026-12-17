"use strict";

function findCalCentralScores() {
  const scores = new Map();
  const label = /^(?:(?:final|course|official|midterm|posted)\s+)?grades?$|^(?:(?:term|semester|overall|cumulative|uc|career)\s+)*gpa$/i;
  const grade = /^(?:[A-DF][+−-]?|P|NP|S|U|I|IP|NR|RD|FP|Pass|No Pass|Satisfactory|Unsatisfactory|Incomplete|\d+(?:\.\d+)?%?)$/i;

  function collect(element, context) {
    if (!element || element.closest("thead, select, button, [contenteditable=true]")) return;
    const value = element.querySelector(":scope > [data-gsh-content]") || element;
    if (grade.test(value.textContent.trim())) scores.set(element, /gpa/i.test(context) ? "gpa" : "grade");
  }

  for (const table of document.querySelectorAll("table")) {
    const header = table.tHead?.rows[0] || table.rows[0];
    if (!header) continue;
    for (const cell of header.cells) {
      if (!label.test(cell.textContent.trim())) continue;
      for (const row of table.rows) {
        if (row !== header) collect(row.cells[cell.cellIndex], cell.textContent);
      }
    }
  }

  for (const el of document.querySelectorAll(
    '[class*="grade" i], [class*="gpa" i], [ng-bind*="grade" i], [ng-bind*="gpa" i], [data-label], [aria-label], dt, th, span, div, strong, label'
  )) {
    if (el.closest("[data-gsh-content], .gsh-reveal, .gsh-hide")) continue;
    const name = el.getAttribute("data-label") || el.getAttribute("aria-label") || "";
    const field = el.className + " " + (el.getAttribute("ng-bind") || "");
    if (label.test(name) || /(?:grade|gpa)(?:$|[\s_-])/i.test(field)) collect(el, name + " " + field);
    // Some cards render the label as a text node before a styled value.
    if (el.firstChild?.nodeType === Node.TEXT_NODE && el.firstElementChild &&
        label.test(el.firstChild.textContent.trim().replace(/:$/, ""))) {
      collect(el.querySelector(":scope > :first-child:not(.gsh-reveal), :scope > .gsh-reveal + *"), el.firstChild.textContent);
    }
    if (el.childElementCount === 0 && label.test(el.textContent.trim().replace(/:$/, ""))) {
      let sibling = el.nextElementSibling;
      if (sibling?.matches(".gsh-reveal")) sibling = sibling.nextElementSibling;
      collect(sibling, el.textContent);
    }
  }
  // A grade can have both a labeled cell and a styled inner span.
  for (const el of scores.keys()) {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (scores.has(parent)) {
        scores.delete(el);
        break;
      }
    }
  }
  return scores;
}
