// Uses the guarded debug fixture and a disposable database only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { scratch, visit } from './desktopFixture.mjs';

const company = crypto.randomUUID();
const backup = path.join(scratch, 'backup.sqlite');
const recovered = path.join(scratch, 'recovered.sqlite');
const call = (page, command, args) => page.evaluate(
  ({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args}
);

await visit(async page => {
  await call(page, 'palace_create_world', {id:company, name:'Recovery fixture', description:'Disposable', template:'operations'});
  await call(page, 'database_backup', {destination:backup});
  await assert.rejects(call(page, 'database_backup', {destination:backup}));
  await call(page, 'database_recover_copy', {source:backup, destination:recovered});
  await assert.rejects(call(page, 'database_recover_copy', {source:backup, destination:recovered}));
  await assert.rejects(call(page, 'database_recover_copy', {source:backup, destination:backup}));
  const invalid = path.join(scratch, 'invalid.sqlite');
  fs.writeFileSync(invalid, 'not a database');
  await assert.rejects(call(page, 'database_recover_copy', {source:invalid, destination:path.join(scratch, 'bad.sqlite')}));
  for (const file of [backup, recovered]) {
    const db = new DatabaseSync(file, {readOnly:true});
    try {
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      assert.equal(db.prepare('SELECT count(*) AS n FROM palace_worlds WHERE id = ?').get(company).n, 1);
    } finally { db.close(); }
  }
});
await delay(2000);
await visit(async page => {
  const worlds = await call(page, 'palace_list_worlds', {});
  assert.ok(worlds.some(world => world.id === company), 'live fixture survives backup and restart');
  await page.getByRole('button', {name:'Recovery fixture', exact:true}).click();
  await page.getByRole('button', {name:'Company settings', exact:true}).press('Enter');
  const disclosure = page.locator('.database-recovery > summary');
  await disclosure.press('Enter');
  const backupInput = page.getByLabel('New backup file path');
  const sourceInput = page.getByLabel('Existing backup file path');
  const recoveredInput = page.getByLabel('New recovery copy file path');
  const backupButton = page.getByRole('button', {name:'Create backup', exact:true});
  const recoverButton = page.getByRole('button', {name:'Create recovery copy', exact:true});
  assert.equal(await backupButton.isDisabled(), true);
  assert.equal(await recoverButton.isDisabled(), true);
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:844});
    const [client,scroll] = await page.evaluate(() => [document.documentElement.clientWidth,document.documentElement.scrollWidth]);
    assert.ok(scroll <= client + 1, `Recovery settings overflow at ${width}px`);
    const evidenceDir = path.resolve('docs/recovery');
    fs.mkdirSync(evidenceDir, {recursive:true});
    await page.locator('.database-recovery').screenshot({path:path.join(evidenceDir, `settings-${width}.png`)});
  }
  const uiBackup = path.join(scratch, 'ui-backup.sqlite');
  const uiRecovered = path.join(scratch, 'ui-recovered.sqlite');
  await backupInput.fill(uiBackup);
  await backupButton.press('Enter');
  await page.getByRole('status').getByText('Backup created and checked.').waitFor();
  await sourceInput.fill(uiBackup);
  await recoveredInput.fill(uiRecovered);
  await recoverButton.press('Enter');
  await page.getByRole('status').getByText('Recovery copy created and checked. The active database is unchanged.').waitFor();
  const uiDb = new DatabaseSync(uiRecovered, {readOnly:true});
  try { assert.equal(uiDb.prepare('SELECT count(*) AS n FROM palace_worlds WHERE id = ?').get(company).n, 1); }
  finally { uiDb.close(); }
  await recoverButton.click();
  await page.getByRole('alert').waitFor();
  assert.ok((await page.getByRole('alert').innerText()).trim(), 'existing destination reports an error');
});
await delay(2000);
const recoveredProfile = path.join(scratch, 'recovered-profile');
fs.mkdirSync(recoveredProfile);
fs.copyFileSync(recovered, path.join(recoveredProfile, 'company.sqlite'), fs.constants.COPYFILE_EXCL);
await visit(async page => {
  const worlds = await call(page, 'palace_list_worlds', {});
  assert.ok(worlds.some(world => world.id === company), 'recovered copy opens in a fresh disposable profile');
}, {databaseDirectory: recoveredProfile});
console.log('PASS disposable database backup, recovery, rejection, restart and recovered-profile launch');
