const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function testPensieve(page) {
  const config = require("./manifest.json").content_scripts.find(script => script.js.includes("pensieve.js"));
  const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");
  const styles = config.css.map(file => `<style>${read(file)}</style>`).join("");
  const scripts = config.js.map(file => `<script>${read(file)}</script>`).join("");
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const html = `<!doctype html><meta charset="utf-8">${styles}${scripts}
    <style>#row { position:relative } #row a::after { content:""; position:absolute; inset:0 }</style>
    <div id="row"><a data-row-target href="#opened">Midterm</a>
      <span id="graded" data-slot="badge">Graded · 71.5 / 80 pts</span>
      <span data-testid="counted-score-tag" data-scaled>Your quiz score: 8 / 10 pts</span></div>
    <span data-slot="badge" class="bg-green-100">Submitted</span>
    <span data-slot="badge">Due 12/15</span>
    <div><h3>Document</h3><span class="tabular-nums">Page 2 / 3</span></div><span class="score">Unrelated</span>
    <div data-grading-detail-section-title><div><h2>Score</h2></div>
      <div class="tabular-nums" id="total"><span>14</span><span> / 20</span></div></div>
    <p data-testid="counted-score-note">Your quiz score is 8 / 10 pts, from Quiz B</p>
    <div class="h-8"><h3>Question 1</h3><span class="tabular-nums" id="q"><span>2</span><span> / 5</span></span></div>
    <div><h4><button>Part A</button></h4><span class="flex-1"></span><span class="tabular-nums" id="part">0 / 1</span></div>
    <div class="text-xl tabular-nums" id="online-total">Score: 12 / 15 pts</div>
    <div id="online"><button id="problem-123-toggle" onclick="this.ariaExpanded='true'">
      <div><span class="font-medium">Question 2 / 3</span></div>
      <div><div class="font-medium">Resolved</div><div class="font-medium" id="online-score">3 / 4 pts</div></div>
    </button></div>
    <ul><li id="programming-test-result-1"><button>Test case</button>
      <div class="tabular-nums" id="test-score"><div><span>0.5 / 2 pts</span></div></div>
    </li></ul>`;
  // Serve local markup only, including for the legacy domain and reloads.
  await page.route("**/*", route => route.fulfill({ contentType: "text/html", body: html }));
  const hidden = () => page.locator("[data-gsh-hidden]").count();
  for (const host of ["pensieve.co", "pensive.com"]) {
    assert.ok(config.matches.includes(`https://*.${host}/*`));
    await page.goto(`https://www.${host}/student/classes/mock/my-assignments`);
    assert.equal(await hidden(), 9);
    assert.equal(await page.locator(".gsh-reveal").count(), 9);
    assert.equal(await page.locator(".score").evaluate(el => getComputedStyle(el).opacity), "1");
    assert.equal(await page.getByText("Submitted", { exact: true }).isVisible(), true);
    assert.equal(await page.getByText("Due 12/15").isVisible(), true);
    assert.equal(await page.getByText("Page 2 / 3").isVisible(), true);
    assert.equal(await page.getByText("Question 2 / 3").isVisible(), true);
    assert.equal(await page.locator("#total").isVisible(), false);
    await page.locator("#row .gsh-reveal").first().click();
    assert.equal(await page.locator("#graded").isVisible(), true);
    assert.equal(new URL(page.url()).hash, "");
    await page.keyboard.press("Space");
    assert.equal(await page.locator("#graded").isVisible(), false);
  }

  assert.equal(await page.locator("button button").count(), 0);
  await page.locator("#online .gsh-reveal").click();
  assert.equal(await page.locator("#online-score").isVisible(), true);
  assert.equal(await page.locator("#problem-123-toggle").getAttribute("aria-expanded"), null);
  await page.locator("#online .gsh-hide").click();
  await page.locator("#problem-123-toggle").click();
  assert.equal(await page.locator("#problem-123-toggle").getAttribute("aria-expanded"), "true");
  const count = await page.evaluate(() => {
    let result;
    window.receiveMessage({ type: "reveal-question-scores" }, { id: "test-extension" }, r => { result = r; });
    return result.count;
  });
  assert.equal(count, 4);
  for (const id of ["q", "part", "online-score", "test-score"]) {
    assert.equal(await page.locator("#" + id).isVisible(), true);
  }
  assert.equal(await hidden(), 5);
  await page.locator("#q span").first().evaluate(el => { el.firstChild.data = "4"; });
  assert.equal(await page.locator("#q").isVisible(), false);
  await page.evaluate(() => {
    history.pushState({}, "", "/student/classes/mock/my-assignments/exams/b/submissions/2");
    document.querySelector("#graded").textContent = "Submitted";
  });
  assert.equal(await page.locator("#graded").isVisible(), true);
  assert.equal(await hidden(), 8);
  await page.evaluate(() => chrome.storage.local.set({ hideQuestionScores: false }));
  assert.equal(await hidden(), 4);
  await page.evaluate(() => chrome.storage.local.set({ enabled: false }));
  assert.equal(await hidden(), 0);
  await page.evaluate(() => chrome.storage.local.set({ enabled: true, hideQuestionScores: true }));
  assert.equal(await hidden(), 8);
  await page.locator("#graded").evaluate(el => { el.textContent = "Graded · 0 / 5 pts"; });
  assert.equal(await hidden(), 9);
  await page.locator("#online .gsh-reveal").click();
  await page.reload();
  assert.equal(await hidden(), 9);
  await page.goto("https://www.pensive.com/teacher/classes/mock/my-assignments");
  assert.equal(await page.locator(".gsh-reveal").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS: Pensieve dashboards, totals, questions, test points, navigation, status updates, bulk reveal, settings and reload.");
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(__dirname, "test.html")).href);
    await page.waitForFunction(() => document.querySelectorAll(".gsh-reveal").length === 3);
    assert.equal(await page.locator("#first").isVisible(), false);
    assert.equal(await page.locator("#fallback [data-gsh-content]").isVisible(), false);
    assert.equal(await page.getByText("Not graded", { exact: true }).isVisible(), true);
    assert.equal(await page.getByRole("link", { name: "Homework 1" }).isVisible(), true);
    await page.getByRole("button", { name: "Reveal hidden score" }).first().click();
    assert.equal(await page.locator("#first").isVisible(), true);
    await page.getByRole("button", { name: "Hide score again" }).click();
    assert.equal(await page.locator("#first").isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Reveal hidden score");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#first").isVisible(), true);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Hide score again");
    assert.equal(await page.locator(".submissionOutline--totalScore").isVisible(), false);
    await page.locator("#fallback .gsh-reveal").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#fallback [data-gsh-content]").isVisible(), true);
    await page.keyboard.press("Space");
    assert.equal(await page.locator("#fallback [data-gsh-content]").isVisible(), false);
    assert.equal(await page.locator("#first").isVisible(), true);
    await page.keyboard.press("Enter");
    await page.screenshot({ path: path.join(__dirname, "hide-again-preview.png") });
    await page.locator(".submissionOutline--totalScore").locator("xpath=preceding-sibling::button").click();
    assert.equal(await page.locator(".submissionOutline--totalScore .score").evaluate(el => getComputedStyle(el).opacity), "1");
    await page.locator("#add").click();
    await page.waitForFunction(() => document.querySelectorAll(".gsh-reveal").length === 4);
    assert.equal(await page.locator("#dynamic .questionHeader--score").isVisible(), false);
    await page.locator("#dynamic .gsh-reveal").focus();
    await page.keyboard.press("Space");
    assert.equal(await page.locator("#dynamic .questionHeader--score").isVisible(), true);
    await page.locator("#update").click();
    await page.waitForFunction(() => document.querySelector("#first").hasAttribute("data-gsh-hidden"));
    assert.equal(await page.locator("#first + .gsh-hide").isVisible(), false);
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll(".gsh-reveal").length === 3);
    assert.equal(await page.locator("#first").isVisible(), false);
    assert.deepEqual(errors, []);
    // Actual Gradescope component structure, with invented scores.
    await page.goto("about:blank");
    await page.setContent('<p class="submissionOutlineHeader--totalPoints">7 / 10 pts</p><span class="submissionOutlineQuestion--weightAndScore submissionOutlineQuestion--weightAndScore-highlight"><div aria-label="3 out of 5 points"><span><span class="submissionOutlineQuestion--score">3</span> / 5</span></div></span>');
    await page.addStyleTag({ path: path.join(__dirname, "content.css") });
    await page.addScriptTag({ path: path.join(__dirname, "content.js") });
    assert.equal(await page.getByRole("button", { name: "Reveal hidden score" }).count(), 2);
    assert.equal(await page.locator(".submissionOutlineHeader--totalPoints").isVisible(), false);
    assert.equal(await page.getByLabel("3 out of 5 points").isVisible(), false);
    await page.getByRole("button", { name: "Reveal hidden score" }).last().click();
    assert.equal(await page.getByLabel("3 out of 5 points").isVisible(), true);
    assert.equal(await page.locator(".submissionOutlineQuestion--score").evaluate(el => getComputedStyle(el).opacity), "1");
    assert.equal(await page.locator(".submissionOutlineHeader--totalPoints").isVisible(), false);
    console.log("PASS: concealment, independent reveal, nested scores, Enter/Space, dynamic scores, updates, reload, and unchanged status/links.");
    const settingsPage = await browser.newPage();
    await settingsPage.addInitScript(() => {
      const listeners = [];
      window.chrome = {
        runtime: { id: "test-extension", onMessage: { addListener: listener => { window.receiveMessage = listener; } } },
        tabs: {
          query: async () => [{ id: 7 }],
          sendMessage: async (id, message) => {
            window.lastMessage = { id, message };
            if (window.failMessage) throw new Error("No receiver");
            return { count: window.revealCount ?? 2 };
          }
        },
        storage: {
        local: {
          get: async defaults => ({ ...defaults, ...JSON.parse(localStorage.getItem("testSettings") || "{}") }),
          set: async values => {
            if (window.failSave) throw new Error("Test save failure");
            localStorage.setItem("testSettings", JSON.stringify({ ...JSON.parse(localStorage.getItem("testSettings") || "{}"), ...values }));
            const changes = Object.fromEntries(Object.entries(values).map(([key, newValue]) => [key, { newValue }]));
            listeners.forEach(listener => listener(changes, "local"));
          }
        },
        onChanged: { addListener: listener => listeners.push(listener) }
      } };
    });
    await settingsPage.goto(pathToFileURL(path.join(__dirname, "test.html")).href);
    await settingsPage.locator("#add").click();
    await settingsPage.locator("#dynamic .gsh-reveal").waitFor();
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideQuestionScores: false }));
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").isVisible(), true);
    assert.equal(await settingsPage.locator("#first").isVisible(), false);
    await settingsPage.locator("#add").click();
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").last().isVisible(), true);
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideQuestionScores: true }));
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").first().isVisible(), false);
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideQuestionScores: false }));
    await settingsPage.reload();
    await settingsPage.locator("#add").click();
    await settingsPage.locator("#dynamic .questionHeader--score").waitFor({ state: "visible" });
    assert.equal(await settingsPage.locator("#first").isVisible(), false);
    await settingsPage.goto(pathToFileURL(path.join(__dirname, "popup.html")).href);
    await settingsPage.waitForFunction(() => !document.querySelector("#questions").disabled);
    assert.equal(await settingsPage.locator("#questions").isChecked(), false);
    await settingsPage.locator("#questions").check();
    await settingsPage.getByText("Question scores are now hidden.").waitFor();
    await settingsPage.reload();
    await settingsPage.waitForFunction(() => !document.querySelector("#questions").disabled);
    assert.equal(await settingsPage.locator("#questions").isChecked(), true);
    await settingsPage.evaluate(() => { window.failSave = true; });
    await settingsPage.locator("#questions").click();
    await settingsPage.getByText("Couldn't save. Please try again.").waitFor();
    assert.equal(await settingsPage.locator("#questions").isChecked(), true);
    await settingsPage.reload();
    await settingsPage.waitForFunction(() => !document.querySelector("#questions").disabled);
    await settingsPage.locator("#questions").uncheck();
    await settingsPage.getByText("Question scores are now visible.").waitFor();
    await settingsPage.locator("#enabled").uncheck();
    await settingsPage.getByText("Score hider is off. All scores are visible.").waitFor();
    assert.equal(await settingsPage.locator("#questions").isDisabled(), true);
    await settingsPage.reload();
    await settingsPage.waitForFunction(() => !document.querySelector("#enabled").disabled);
    assert.equal(await settingsPage.locator("#enabled").isChecked(), false);
    assert.equal(await settingsPage.locator("#questions").isChecked(), false);
    await settingsPage.goto(pathToFileURL(path.join(__dirname, "test.html")).href);
    await settingsPage.locator("#first").waitFor({ state: "visible" });
    assert.equal(await settingsPage.getByRole("button", { name: "Hide score again" }).count(), 0);
    assert.equal(await settingsPage.locator("#fallback [data-gsh-content]").isVisible(), true);
    await settingsPage.locator("#add").click();
    await settingsPage.locator("#dynamic .questionHeader--score").waitFor({ state: "visible" });
    await settingsPage.locator("#update").click();
    assert.equal(await settingsPage.locator("#first").isVisible(), true);
    await settingsPage.evaluate(() => chrome.storage.local.set({ enabled: true }));
    assert.equal(await settingsPage.locator("#first").isVisible(), false);
    assert.equal(await settingsPage.locator("#fallback [data-gsh-content]").isVisible(), false);
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").isVisible(), true);
    await settingsPage.evaluate(() => chrome.storage.local.set({ enabled: false }));
    assert.equal(await settingsPage.locator("#first").isVisible(), true);
    await settingsPage.evaluate(() => chrome.storage.local.set({ enabled: true, hideQuestionScores: true }));
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").isVisible(), false);
    await settingsPage.locator("#add").click();
    const revealResult = await settingsPage.evaluate(() => {
      let result;
      window.receiveMessage({ type: "reveal-question-scores" }, { id: "test-extension" }, response => { result = response; });
      return result;
    });
    assert.equal(revealResult.count, 2);
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").first().isVisible(), true);
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").last().isVisible(), true);
    await settingsPage.getByRole("button", { name: "Hide score again" }).first().click();
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").first().isVisible(), false);
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").last().isVisible(), true);
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideQuestionScores: false }));
    assert.equal(await settingsPage.getByRole("button", { name: "Hide score again" }).count(), 0);
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideQuestionScores: true }));
    assert.equal(await settingsPage.locator("#first").isVisible(), false);
    assert.equal(await settingsPage.locator(".submissionOutline--totalScore").isVisible(), false);
    await settingsPage.reload();
    await settingsPage.locator("#add").click();
    await settingsPage.locator("#dynamic .gsh-reveal").waitFor();
    assert.equal(await settingsPage.locator("#dynamic .questionHeader--score").isVisible(), false);
    await settingsPage.goto(pathToFileURL(path.join(__dirname, "popup.html")).href);
    await settingsPage.waitForFunction(() => !document.querySelector("#enabled").disabled);
    await settingsPage.evaluate(() => { window.failSave = true; });
    await settingsPage.locator("#enabled").click();
    await settingsPage.getByText("Couldn't save. Please try again.").waitFor();
    assert.equal(await settingsPage.locator("#enabled").isChecked(), true);
    assert.equal(await settingsPage.locator("#questions").isDisabled(), false);
    await settingsPage.reload();
    await settingsPage.waitForFunction(() => !document.querySelector("#enabled").disabled);
    await settingsPage.locator("#reveal-questions").click();
    await settingsPage.getByText("Revealed 2 question scores. Total score unchanged.").waitFor();
    assert.deepEqual(await settingsPage.evaluate(() => window.lastMessage), { id: 7, message: { type: "reveal-question-scores" } });
    await settingsPage.evaluate(() => { window.revealCount = 0; });
    await settingsPage.locator("#reveal-questions").click();
    await settingsPage.getByText("No hidden question scores on this page.").waitFor();
    await settingsPage.evaluate(() => { window.failMessage = true; });
    await settingsPage.locator("#reveal-questions").click();
    await settingsPage.getByText("Open a Gradescope or Pensieve submission and refresh it, then try again.").waitFor();
    assert.equal(await settingsPage.locator("#reveal-questions").isEnabled(), true);
    await settingsPage.reload();
    await settingsPage.waitForFunction(() => !document.querySelector("#enabled").disabled);
    await settingsPage.setViewportSize({ width: 352, height: 600 });
    await settingsPage.locator("#hideGpa").uncheck();
    await settingsPage.reload();
    await settingsPage.waitForFunction(() => !document.querySelector("#enabled").disabled);
    assert.equal(await settingsPage.locator("#hideGpa").isChecked(), false);
    await settingsPage.locator("#hideGpa").check();
    assert.ok(await settingsPage.evaluate(() => document.body.scrollHeight <= 600));
    await settingsPage.screenshot({ path: path.join(__dirname, "settings-preview.png") });
    console.log("PASS: setting toggles, new question scores, totals unchanged, saved preference, popup persistence, and save-failure rollback (mock Chrome storage).");
    console.log("PASS: master switch, persisted off state, dynamic scores while off, re-enable with preserved question preference, and master-switch save rollback.");
    console.log("PASS: bulk question reveal, totals unchanged, reset after reload, popup message target, empty results, and missing receiver (mock Chrome messaging).");
    console.log("PASS: hide again by click/keyboard, focus restoration, independent scores, bulk-revealed scores, and cleanup after updates/settings changes.");
    const layoutPage = await browser.newPage({ viewport: { width: 390, height: 360 } });
    await layoutPage.setContent(`<style>
      body { margin: 16px; background: #202323; color: #eee; font: 16px/1.4 system-ui; }
      .question { display: flex; align-items: start; gap: 8px; margin-bottom: 24px; }
      h3 { flex: 1 1 220px; margin: 0; font: inherit; }
      .submissionOutlineQuestion--weightAndScore { flex: 0 0 auto; }
    </style><div class="question"><h3>Problem 1. Altruism and Charitable Donations</h3><span class="submissionOutlineQuestion--weightAndScore">12 pts</span></div>
    <div class="question"><h3>Problem 2. Expected Utility and Insurance</h3><span class="submissionOutlineQuestion--weightAndScore">10 pts</span></div>`);
    await layoutPage.addStyleTag({ path: path.join(__dirname, "content.css") });
    await layoutPage.addScriptTag({ path: path.join(__dirname, "content.js") });
    await layoutPage.getByRole("button", { name: "Reveal hidden score" }).first().click();
    const layout = await layoutPage.evaluate(() => {
      const row = document.querySelector('.question');
      const title = row.querySelector('h3');
      const button = row.querySelector('.gsh-hide');
      return {
        wraps: title.getBoundingClientRect().height > parseFloat(getComputedStyle(title).lineHeight),
        fits: row.scrollWidth <= row.clientWidth,
        buttonFits: button.getBoundingClientRect().right <= row.getBoundingClientRect().right,
        titleWhitespace: getComputedStyle(title).whiteSpace
      };
    });
    assert.equal(layout.wraps, true);
    assert.equal(layout.fits, true);
    assert.equal(layout.buttonFits, true);
    assert.notEqual(layout.titleWhitespace, 'nowrap');
    await layoutPage.screenshot({ path: path.join(__dirname, 'wrapping-preview.png') });
    console.log('PASS: long question title wraps and revealed controls fit a narrow sidebar.');
    await testPensieve(settingsPage);
    const cal = await browser.newPage();
    const config = require("./manifest.json").content_scripts.find(c => c.js.includes("calcentral.js"));
    assert.deepEqual(config.matches, ["https://calcentral.berkeley.edu/*"]);
    await cal.setContent('<table><tr><th>Units</th><th>Final Grade</th></tr><tr><td>4</td><td><span class="course-grade">A-</span></td></tr><tr><td>3</td><td>NP</td></tr></table><div>Grade: <strong>P</strong></div><dt>Term GPA</dt><dd>3.51</dd><span class="grading-option">P/NP</span>');
    for (const path of config.css) await cal.addStyleTag({ path });
    for (const path of config.js) await cal.addScriptTag({ path });
    assert.equal(await cal.locator("[data-gsh-hidden]").count(), 4);
    await cal.locator(".gsh-reveal").first().click();
    assert.ok(await cal.getByText("A-", { exact: true }).isVisible());
    await cal.locator(".gsh-hide:visible").click();
    await cal.evaluate(() => document.querySelector("td:nth-child(2)").textContent = "B+");
    await cal.locator("td [data-gsh-hidden]").first().waitFor({ state: "attached" });
    assert.equal(await cal.locator("[data-gsh-hidden]").count(), 4);
    const mock = file => fs.readFileSync(path.join(__dirname, file), "utf8");
    let posted = "";
    await settingsPage.route("https://calcentral.berkeley.edu/**", route => route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><style>" + config.css.map(mock).join("\n") + "</style>" +
        config.js.map(file => "<script>" + mock(file) + "</script>").join("") +
        "<table><tr><th>Grade</th></tr><tr><td>" + posted + "</td></tr></table><dt>GPA</dt><dd>3.25</dd>"
    }));
    await settingsPage.goto("https://calcentral.berkeley.edu/academics");
    const gradeCell = settingsPage.locator("td");
    assert.equal(await gradeCell.innerText(), "");
    await gradeCell.evaluate(cell => cell.textContent = "A");
    await gradeCell.locator(".gsh-reveal").click();
    await gradeCell.locator("[data-gsh-content]").evaluate(el => el.textContent = "B");
    assert.equal(await gradeCell.innerText(), "Click to reveal");
    await gradeCell.locator(".gsh-reveal").click();
    posted = "B";
    await settingsPage.reload();
    assert.equal(await gradeCell.innerText(), "Click to reveal");
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideGpa: false }));
    assert.ok(await settingsPage.locator("dd").isVisible());
    assert.equal(await gradeCell.innerText(), "Click to reveal");
    await settingsPage.evaluate(() => chrome.storage.local.set({ hideGpa: true, hideGrades: false }));
    assert.equal(await gradeCell.innerText(), "B");
    assert.ok(await settingsPage.locator("dd").isHidden());
    console.log("PASS: CalCentral grades, GPA, reveal, hide and updates.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
