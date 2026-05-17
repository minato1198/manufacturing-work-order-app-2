const express = require('express');
const path = require('path');
const router = express.Router();

// 従業員データ読み込み
function loadEmployees() {
  const data = require(path.join(__dirname, '../data/employees.json'));
  return data.employees;
}

// ログイン認証
router.post('/login', (req, res) => {
  const { employeeId } = req.body;
  const employees = loadEmployees();
  const employee = employees.find((e) => e.id === employeeId);

  if (!employee) {
    return res.status(401).json({ error: '従業員IDが登録されていません' });
  }

  res.json({
    employeeId: employee.id,
    name: employee.name,
    role: employee.role,
  });
});

module.exports = router;
