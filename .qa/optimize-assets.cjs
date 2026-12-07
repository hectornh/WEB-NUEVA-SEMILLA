/* Mechanical image encoding only. Original supplied assets remain untouched. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1205-1369-0_26.1205.1369.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/sharp');

const site = path.resolve(__dirname, '..');
const assets = path.join(site, 'assets');
const output = path.join(assets, 'optimized');

async function inspect(file, animated = false) {
  const metadata = await sharp(file, { animated }).metadata();
  return {
    width: metadata.width,
    height: metadata.pageHeight || metadata.height,
    pages: metadata.pages || 1,
    delay: metadata.delay || null,
    hasAlpha: metadata.hasAlpha,
    bytes: fs.statSync(file).size,
  };
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const manifest = [];
  const files = fs.readdirSync(assets).filter(file => /\.(png|jpe?g)$/i.test(file) && !file.startsWith('logo-'));
  for (const file of files) {
    const input = path.join(assets, file);
    const name = path.parse(file).name + '.webp';
    const destination = path.join(output, name);
    const portrait = file.startsWith('persona-');
    await sharp(input)
      .rotate()
      .resize({ width: portrait ? 640 : 1200, withoutEnlargement: true })
      .webp({ quality: portrait ? 88 : 86, alphaQuality: 100, effort: 6 })
      .toFile(destination);
    manifest.push({
      source: 'assets/' + file,
      output: 'assets/optimized/' + name,
      before: await inspect(input),
      after: await inspect(destination),
    });
  }

  const logoSource = path.join(assets, 'logo-20-aniversario.webp');
  const logoAnimation = path.join(output, 'logo-20-aniversario.webp');
  const logoStill = path.join(output, 'logo-20-aniversario-static.webp');
  await sharp(logoSource, { animated: true })
    .resize({ width: 900, withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 100, effort: 6 })
    .toFile(logoAnimation);
  await sharp(logoSource, { page: 0, pages: 1 })
    .resize({ width: 900, withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 100, effort: 6 })
    .toFile(logoStill);
  const before = await inspect(logoSource, true);
  const after = await inspect(logoAnimation, true);
  if (before.pages !== after.pages || JSON.stringify(before.delay) !== JSON.stringify(after.delay)) {
    throw new Error('Logo animation frame count or timing changed. Do not integrate this output.');
  }
  manifest.push({ source: 'assets/logo-20-aniversario.webp', output: 'assets/optimized/logo-20-aniversario.webp', before, after });
  manifest.push({ source: 'assets/logo-20-aniversario.webp', output: 'assets/optimized/logo-20-aniversario-static.webp', purpose: 'reduced-motion', before, after: await inspect(logoStill) });
  const totals = manifest.filter(item => item.purpose !== 'reduced-motion').reduce((total, item) => ({ before: total.before + item.before.bytes, after: total.after + item.after.bytes }), { before: 0, after: 0 });
  fs.writeFileSync(path.join(__dirname, 'asset-manifest.json'), JSON.stringify({ totals, files: manifest }, null, 2));
  console.log(JSON.stringify({ totals, savingsPercent: Math.round((1 - totals.after / totals.before) * 100), files: manifest.map(item => ({ source: item.source, output: item.output, width: item.after.width, height: item.after.height, pages: item.after.pages, bytes: item.after.bytes })) }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
