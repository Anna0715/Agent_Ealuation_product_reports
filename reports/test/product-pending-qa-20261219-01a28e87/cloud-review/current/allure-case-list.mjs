import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Allure 3.33.0 Tree: render every child in an expanded group. Keep the
// native search, status projection, ordering, focus and collapse behavior.
const original = 'W=e.trees.length+e.leaves.length,[H,X]=(0,c.J0)(30)';
const complete = 'W=e.trees.length+e.leaves.length,[H,X]=(0,c.J0)(Number.POSITIVE_INFINITY/*report-full-case-list:v1*/)';
const children = 'const ee=Math.min(e.trees.length,H),te=e.trees.slice(0,ee),re=e.leaves.slice(0,Math.max(0,H-e.trees.length))';
const count = (source, text) => source.split(text).length - 1;

export function fullCaseListSource(source) {
  if (count(source, original) + count(source, complete) !== 1
      || count(source, children) !== 1
      || count(source, 'H<W&&') !== 1
      || count(source, '"data-testid":"tree-show-more"') !== 1
      || count(source, 'onClick:()=>X(e=>e+30)') !== 1) {
    throw Error('Allure用例列表版本已变化，需校准全量展示适配（3.33.0）');
  }
  return source.replace(original, complete);
}

export async function installFullCaseList(directory) {
  const names = (await fs.readdir(directory)).filter(name => /^app(?:-shared)?-.+\.js$/.test(name));
  if (names.length !== 1) throw Error('无法确认Allure用例列表入口：' + directory);
  const name = names[0], file = path.join(directory, name);
  const source = fullCaseListSource(await fs.readFile(file, 'utf8'));
  const sha256 = crypto.createHash('sha256').update(source).digest('hex');
  const index = path.join(directory, 'index.html'), html = await fs.readFile(index, 'utf8');
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escaped + '(?:\\?[^"\'<>]*)?(?=["\'])', 'g');
  if ([...html.matchAll(pattern)].length !== 1) throw Error('Allure应用脚本引用不唯一：' + directory);
  await fs.writeFile(file, source);
  await fs.writeFile(index, html.replace(pattern, name + '?review_bridge=' + sha256.slice(0, 16)));
  return { directory, bundle: name, sha256, pagination: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.length < 3) throw Error('请提供Allure报告目录');
  for (const directory of process.argv.slice(2)) console.log(JSON.stringify(await installFullCaseList(directory)));
}
