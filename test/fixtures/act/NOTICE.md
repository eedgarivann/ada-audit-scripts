# ACT Rules test cases

The HTML files in this directory are unmodified copies of W3C ACT Rules test cases, retrieved on 2026-11-28 from the manifest at <https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases.json>. Each file's source URL, rule, expected outcome, and SHA-256 are in `bench/act-provenance.json`.

They are published by the ACT Rules Community Group under the [W3C Software and Document License (2023)](https://www.w3.org/copyright/software-license-2023/). The license page linked from the manifest is <https://act-rules.github.io/pages/license/>.

Copyright © 2026 World Wide Web Consortium, (Massachusetts Institute of Technology, European Research Consortium for Informatics and Mathematics, Keio University, Beihang). All Rights Reserved. This work is distributed under the W3C Software and Document License in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.

This repository did not modify the test case HTML. The selection (which cases were copied) is recorded in the provenance file: the first failed and passed examples of each listed rule, ordered by `testcaseId`. Approved rules were preferred. Proposed rules are included only where no approved rule covers a success criterion this suite checks (2.5.3, 2.1.2, 2.4.6), and those cases are marked `"approved": false`.

A few cases reference scripts, style sheets, or images at `/WAI/content-assets/wcag-act-rules/test-assets/`. Those files were copied unmodified into `test/fixtures/WAI/content-assets/` on the same date so the cases still load when served locally. The HTML was not edited to point at them.
