// ax-tree: CDP Accessibility.getFullAXTree. Accessible name vs visible label (2.5.3) and a few tree diffs.
// Not a screen reader. Chromium only (CDP). Firefox/WebKit jobs record that the tree was not read.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readUrls, safePage, open, outDir, slug, header } from '../core/lib.mjs';
import { diffAxTree } from '../core/ax.mjs';

const args = parseArgs();
const urls = readUrls(args);
if (!urls.length) {
  console.error('usage: node ax-tree.mjs --urls ... [--width 1280]');
  process.exit(1);
}
const width = Number(args.width || 1280);
const dir = outDir(args, 'ax-tree');
const engine = process.env.ADA_ENGINE || 'chromium';
for (const url of urls) {
  const { browser, page } = await safePage(args, { width, height: width < 800 ? 844 : 900 });
  await open(page, url, { strategy: 'settle' });
  const lines = [header('ax-tree', `${url} width=${width} engine=${engine} method=cdp-accessibility-tree`)];
  if (engine !== 'chromium') {
    lines.push(`NOTE\taccessibility tree not read on ${engine} (CDP Accessibility.getFullAXTree is Chromium). Not a screen reader.`);
  } else {
    try {
      const flags = await diffAxTree(page);
      if (!flags.length) lines.push('ok\tno name/label or tree diffs in the sampled nodes');
      for (const f of flags) lines.push(`FLAG\t${f.code}\t${f.detail}\t(${f.sc}) method=cdp-ax-tree confidence=${f.confidence}`);
    } catch (e) {
      lines.push('ERR\t' + String(e.message || e).split('\n')[0]);
    }
  }
  const file = path.join(dir, `${slug(url)}_${width}.txt`);
  fs.writeFileSync(file, lines.join('\n') + '\n');
  console.log(`${url}: ${lines.filter((l) => l.startsWith('FLAG')).length} AX diffs -> ${file}`);
  await browser.close();
}
