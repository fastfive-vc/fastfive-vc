#!/usr/bin/env node
// web/src/app.jsx → web/app.js  (JSX 를 미리 변환해 배포 시 Babel 런타임이 필요 없게 한다)
//
// 사용법:
//   npm install          (최초 1회, devDependencies 설치)
//   node tools/build-app.mjs .
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const babel = require('@babel/core');

const root = path.resolve(process.argv[2] || '.');
const src = path.join(root, 'web', 'src', 'app.jsx');
const out = path.join(root, 'web', 'app.js');

const result = babel.transformSync(readFileSync(src, 'utf8'), {
  filename: 'app.jsx',
  sourceType: 'script',
  presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]],
  comments: true,
  compact: false,
  babelrc: false,
  configFile: false,
});

writeFileSync(
  out,
  '/* Generated from web/src/app.jsx by tools/build-app.mjs. 직접 수정하지 말고 src/app.jsx 를 고친 뒤 빌드하세요. */\n' + result.code + '\n',
  'utf8'
);
console.log('built', out, result.code.length, 'chars');
