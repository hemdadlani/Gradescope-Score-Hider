# Gradescope, Pensieve & CalCentral Score Hider

A Chrome extension that lets you read feedback before you see your grade. It replaces recognized scores with **Click to reveal** buttons so you can uncover one score at a time.

## Install in Chrome

1. Download the repository from GitHub using **Code → Download ZIP** and extract it, or clone it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Refresh any open Gradescope, Pensieve, or CalCentral tabs.

Keep the folder in place while the extension is installed. After updating the files, click **Reload** on the extension card and refresh your course tabs.

## Choose what to reveal

Click **Click to reveal** or focus the button with Tab and press Enter or Space. Select **Hide again** to cover the score. Reloading the page hides revealed scores again according to your settings.

Open the extension from Chrome’s Extensions menu to change how scores appear. All switches start on. Per-question controls never change CalCentral visibility.

| Control | What it does |
| --- | --- |
| **Score hider** | Turn it off to show all scores in open tabs. Turn it back on to restore your hiding preferences. |
| **Course grades** | Cover recognized CalCentral grades, including newly posted grades. |
| **Term and cumulative GPA** | Cover CalCentral GPAs independently of course grades. |
| **Gradescope** / **Pensieve** | Choose which sites hide assignment and question scores. |
| **Hide per-question scores** | Turn it off to read question scores while keeping dashboard scores and totals hidden. |
| **Reveal all question scores** | Reveal currently loaded question scores once in the active tab. Totals and saved settings stay unchanged. |

New or updated scores follow your saved settings.

## Coverage and limitations

- **Gradescope** covers course dashboard scores, submission totals, and individual question scores. The dashboard and submission views have been tested on signed-in pages.
- **Pensieve (Pensive)** targets student assignment badges, submission totals, counted scores for repeat attempts, question and part scores, and programming test points. Coverage has been tested on simulated pages only.

- **CalCentral** targets grade and GPA columns and labeled fields, including letter and pass/no-pass grades. Tested on simulated pages only.

**Grades may still appear** in unfamiliar layouts, rubric feedback, images, PDFs, pass/fail indicators, or custom autograder output.

## Privacy

The extension runs on HTTPS pages under `gradescope.com`, `pensieve.co`, and `pensive.com`, including their subdomains, and on HTTPS pages at calcentral.berkeley.edu. It changes how scores appear in your browser. It does not save or modify grades, send network requests, or collect analytics. Chrome stores your preferences locally in your profile.

## Test locally

Open [test.html](test.html) in Chrome to try the controls with sample scores.

For automated checks, install Node.js and Google Chrome, then run these commands from the repository folder.

```sh
npm install --no-save --package-lock=false playwright
node test.cjs
```

The tests run Chrome through Playwright using mock pages and invented scores for all three sites.
