const express = require('express');
const router = express.Router();
const path = require('path');

const DATA_FILE = path.join(__dirname, '../data/instructions.json');

function loadData() {
  return JSON.parse(require('fs').readFileSync(DATA_FILE, 'utf8'));
}

function saveData(data) {
  require('fs').writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// 未完了の作業指示一覧（ログイン済み従業員向け）
router.get('/', (req, res) => {
  const data = loadData();
  const instructions = data.instructions.filter((i) => i.status === 'pending');
  res.json(instructions);
});

// 単一作業指示の詳細取得
router.get('/:id', (req, res) => {
  const data = loadData();
  const instruction = data.instructions.find((i) => i.id === req.params.id);

  if (!instruction) {
    return res.status(404).json({ error: '作業指示が見つかりません' });
  }

  res.json(instruction);
});

// 作業開始
router.post('/:id/start', (req, res) => {
  const data = loadData();
  const instruction = data.instructions.find((i) => i.id === req.params.id);

  if (!instruction) {
    return res.status(404).json({ error: '作業指示が見つかりません' });
  }

  instruction.status = 'in-progress';
  saveData(data);
  res.json({ message: '作業を開始しました', instruction });
});

// ステップ完了報告
router.post('/:id/complete-step', (req, res) => {
  const data = loadData();
  const instruction = data.instructions.find((i) => i.id === req.params.id);

  if (!instruction) {
    return res.status(404).json({ error: '作業指示が見つかりません' });
  }

  const { stepNumber, checkResults, comment } = req.body;

  const record = {
    employeeId: req.headers['x-employee-id'] || 'unknown',
    instructionId: instruction.id,
    stepNumber,
    checkResults,
    comment: comment || '',
    completedAt: new Date().toISOString(),
  };

  data.records.push(record);
  saveData(data);
  res.json({ message: 'ステップ完了を記録しました', record });
});

// 異常報告
router.post('/:id/report-issue', (req, res) => {
  const data = loadData();
  const instruction = data.instructions.find((i) => i.id === req.params.id);

  if (!instruction) {
    return res.status(404).json({ error: '作業指示が見つかりません' });
  }

  const { stepNumber, issueType, comment } = req.body;

  const record = {
    employeeId: req.headers['x-employee-id'] || 'unknown',
    instructionId: instruction.id,
    stepNumber,
    type: 'issue',
    issueType,
    comment: comment || '',
    reportedAt: new Date().toISOString(),
  };

  data.records.push(record);
  saveData(data);
  res.json({ message: '異常報告を記録しました', record });
});

// 作業完了
router.post('/:id/finish', (req, res) => {
  const data = loadData();
  const instruction = data.instructions.find((i) => i.id === req.params.id);

  if (!instruction) {
    return res.status(404).json({ error: '作業指示が見つかりません' });
  }

  instruction.status = 'completed';

  const record = {
    employeeId: req.headers['x-employee-id'] || 'unknown',
    instructionId: instruction.id,
    type: 'completion',
    completedAt: new Date().toISOString(),
  };

  data.records.push(record);
  saveData(data);
  res.json({ message: '作業が完了しました', record });
});

module.exports = router;
