"use strict";

// Runs before content.js on Pensieve and Pensive only. The app can navigate
// from sign-in to a class or between submissions without a document reload.
function findPensieveScores() {
  const scores = new Map();
  if (!/^\/(?:app\/)?student\//.test(location.pathname)) return scores;

  function collect(selector, pattern, isQuestion) {
    for (const element of document.querySelectorAll(selector)) {
      if (pattern.test(element.textContent.trim())) scores.set(element, isQuestion);
    }
  }

  // Only match numeric grades. These components also show submission
  // statuses, dates, and timers when grades aren't available.
  const fraction = /[-−+]?\d[\d,]*(?:\.\d+)?\s*\/\s*\d[\d,]*(?:\.\d+)?/;
  const points = new RegExp("^" + fraction.source + "(?:\\s*pts?)?$", "i");
  collect('[data-slot="badge"], span.bg-green-100', /^Graded\s*·\s*[-−+]?\d/i, false);
  collect('[data-testid="counted-score-tag"], [data-testid="counted-score-note"]', fraction, false);
  collect("[data-grading-detail-section-title] > .tabular-nums", points, false);
  collect("div.text-xl.tabular-nums", /^Score\s*:\s*[-−+]?\d/i, false);

  // Paper and programming reviews use heading siblings. Online reviews
  // put points in the trailing column of the question's expand button.
  collect("h3 ~ span.tabular-nums, h4 ~ span.tabular-nums", points, true);
  collect('button[id^="problem-"][id$="-toggle"] > div:last-child > div.font-medium', points, true);
  collect('li[id^="programming-test-result-"] div.tabular-nums', /\d\s*pts?$/i, true);
  return scores;
}
