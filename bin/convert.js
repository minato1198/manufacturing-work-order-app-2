#!/usr/bin/env node
/**
 * Markdown -> instructions.json 変換ツール
 *
 * 構造化されたマークダウンファイルから作業指示データを生成し、
 * data/instructions.json に追記します。
 *
 * 使用法:
 *   node bin/convert.js <input.md>
 *   npm run convert <input.md>
 */

const fs = require('fs');
const path = require('path');

// ==================== パーサー ====================

/**
 * front-matter（--- で囲まれたメタデータ）を解析する
 */
function parseFrontMatter(content) {
  const frontMatterRegex = /^---\n([\s\S]*?)\n---/;
  const match = content.match(frontMatterRegex);

  if (!match) {
    console.error('Error: --- で囲まれたメタデータ（front-matter）が必要です。');
    process.exit(1);
  }

  const lines = match[1].split('\n');
  const metadata = {};

  for (const line of lines) {
    // key: value の形式（value内に:が含まれる場合も考慮）
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;

    const key = line.substring(0, colonIndex).trim();
    let value = line.substring(colonIndex + 1).trim();

    // 引用符を解除
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    metadata[key] = value;
  }

  return metadata;
}

/**
 * ステップセクション（## ステップN: タイトル）を解析する
 */
function parseSections(content) {
  // front-matter を除去
  const withoutFrontMatter = content.replace(/^---\n[\s\S]*?\n---/, '').trim();

  // まず全てのステップヘッダーの位置を抽出
  const headerRegex = /##\s+ステップ(\d+):\s+(.+)/g;
  const headers = [];
  let match;

  while ((match = headerRegex.exec(withoutFrontMatter)) !== null) {
    headers.push({
      index: match.index,
      end: match.index + match[0].length,
      stepNumber: parseInt(match[1], 10),
      title: match[2].trim(),
    });
  }

  if (headers.length === 0) return [];

  // ヘッダーの順にソート（念のため）
  headers.sort((a, b) => a.index - b.index);

  const sections = [];
  for (let i = 0; i < headers.length; i++) {
    const header = headers[i];
    // body はヘッダーの次の文字から、次のヘッダーの前まで（なければファイル末尾）
    const bodyEnd = i + 1 < headers.length ? headers[i + 1].index : withoutFrontMatter.length;
    let body = withoutFrontMatter.substring(header.end, bodyEnd).trim();

    // body の先頭が空行で始まっていれば削除（見出し直後の改行）
    body = body.replace(/^\n+/, '').trim();

    sections.push({ stepNumber: header.stepNumber, title: header.title, body });
  }

  return sections;
}

/**
 * 単一ステップのbodyを解析して step オブジェクトに変換する
 */
function parseStep(stepNumber, title, body) {
  const step = {
    stepNumber,
    title,
    description: '',
    partsList: null,
    checkItems: [],
    requiresComment: false,
  };

  if (!body) return step;

  const lines = body.split('\n');
  let currentSection = 'description'; // description | partsList | checkItems
  const checkItemLines = [];

  for (const line of lines) {
    // セクションヘッダーの検出（**必要な部材:** / **チェック項目:**）
    if (line.trim() === '**必要な部材:**') {
      currentSection = 'partsList';
      continue;
    }
    if (line.trim() === '**チェック項目:**') {
      currentSection = 'checkItems';
      continue;
    }

    // 説明セクションの処理
    if (currentSection === 'description') {
      if (line.includes('備考必須')) {
        step.requiresComment = true;
      } else if (!line.startsWith('-') && !line.startsWith('*') && line.trim() !== '') {
        // 箇条書きでなければ説明として扱う
        step.description += (step.description ? ' ' : '') + line.trim();
      }
      continue;
    }

    // partsList の解析（箇条書き）
    if (currentSection === 'partsList' && /^[-*]\s+/.test(line)) {
      const item = line.replace(/^[-*]\s+/, '').trim();
      if (!step.partsList) step.partsList = [];
      step.partsList.push(item);
      continue;
    }

    // checkItems の解析（チェックボックス）
    if (currentSection === 'checkItems' && /^- \[.\]/.test(line)) {
      const isRequired = line.includes('**必須:**');
      // チェックボックスプレフィックスと **必須:** を除去
      let text = line.replace(/^- \[[ xX]\]\s*/, '');
      text = text.replace(/\*\*必須:\*\*/g, '').trim();

      checkItemLines.push({ text, required: isRequired });
      continue;
    }
  }

  step.checkItems = checkItemLines;

  // partsList が空なら null に
  if (step.partsList && step.partsList.length === 0) {
    step.partsList = null;
  }

  return step;
}

// ==================== ID生成 ====================

/**
 * 一意の instruction ID を生成する
 * フォーマット: INST-YYYYMMDD-NNN
 */
function generateId(existingInstructions) {
  const today = new Date();
  const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');
  const prefix = `INST-${dateStr}`;

  // 今日の日付の既存IDから最大番号を抽出
  let maxNum = 0;
  for (const inst of existingInstructions) {
    if (inst.id && inst.id.startsWith(prefix)) {
      const numStr = inst.id.slice(prefix.length + 1);
      const num = parseInt(numStr, 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

// ==================== メイン処理 ====================

function main() {
  const args = process.argv.slice(2);

  // ヘルプ表示
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Markdown -> instructions.json 変換ツール

使用法:
  node bin/convert.js <input.md>     ファイルを変換して data/instructions.json に追記
  npm run convert <input.md>         package.json スクリプト経由

例:
  node bin/convert.js templates/instruction.md
`);
    process.exit(0);
  }

  const inputFile = args[0];

  // ファイル存在チェック
  if (!inputFile) {
    console.error('Error: 変換対象のマークダウンファイルを指定してください。');
    console.error('使用法: node bin/convert.js <input.md>');
    process.exit(1);
  }

  const filePath = path.resolve(inputFile);

  if (!fs.existsSync(filePath)) {
    console.error(`Error: ファイルが見つかりません: ${filePath}`);
    process.exit(1);
  }

  // ファイル読み込み
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    console.error(`Error: ファイルの読み込みに失敗しました: ${err.message}`);
    process.exit(1);
  }

  // front-matter 解析
  const metadata = parseFrontMatter(content);

  if (!metadata.title || !metadata.product) {
    console.error('Error: title と product は必須です。');
    process.exit(1);
  }

  // priority バリデーション
  const validPriorities = ['high', 'medium', 'low'];
  let priority = metadata.priority || 'normal';
  if (!validPriorities.includes(priority)) {
    console.warn(`Warning: priority "${priority}" は無効です。"normal" にフォールバックします。`);
    priority = 'normal';
  }

  // ステップセクション解析
  const sections = parseSections(content);

  if (sections.length === 0) {
    console.error('Error: ## ステップN: タイトル の形式でステップを定義してください。');
    process.exit(1);
  }

  // ステップデータを構築（title を保持）
  const steps = sections.map((section) =>
    parseStep(section.stepNumber, section.title, section.body)
  );

  // ID生成
  const dataFile = path.join(__dirname, '../data/instructions.json');
  let existingData;

  if (fs.existsSync(dataFile)) {
    try {
      existingData = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    } catch (err) {
      console.error(`Error: data/instructions.json の読み込みに失敗しました: ${err.message}`);
      process.exit(1);
    }
  } else {
    // ファイルが存在しない場合は新規作成
    existingData = { instructions: [], records: [] };
    console.warn('Warning: data/instructions.json が存在しません。新規作成します。');
  }

  const newInstruction = {
    id: generateId(existingData.instructions),
    title: metadata.title,
    product: metadata.product,
    line: metadata.line || '未設定',
    status: 'pending',
    priority,
    createdAt: new Date().toISOString(),
    steps,
  };

  // 既存データに追記
  existingData.instructions.push(newInstruction);

  // JSON保存
  try {
    fs.writeFileSync(dataFile, JSON.stringify(existingData, null, 2));
  } catch (err) {
    console.error(`Error: ファイルの保存に失敗しました: ${err.message}`);
    process.exit(1);
  }

  console.log(`完了: "${metadata.title}" を data/instructions.json に追加しました。`);
  console.log(`  ID: ${newInstruction.id}`);
  console.log(`  ステップ数: ${steps.length}`);
}

main();
