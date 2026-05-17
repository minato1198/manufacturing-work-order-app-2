/**
 * 作業指示システム - フロントエンド SPA
 */

// ==================== 状態管理 ====================
const state = {
  currentUser: null,
  currentInstruction: null,
  currentStepIndex: 0,
  checkResults: {}, // ステップごとのチェック結果
};

// ==================== DOM要素 ====================
const views = {
  login: document.getElementById('login-view'),
  home: document.getElementById('home-view'),
  execution: document.getElementById('execution-view'),
  completion: document.getElementById('completion-view'),
};

const loginForm = document.getElementById('login-form');
const employeeIdInput = document.getElementById('employee-id');
const userNameSpan = document.getElementById('user-name');
const instructionListEl = document.getElementById('instruction-list');
const instructionTitleEl = document.getElementById('instruction-title');
const stepIndicatorEl = document.getElementById('step-indicator');
const stepContentEl = document.getElementById('step-content');
const completionMessageEl = document.getElementById('completion-message');
const issueDialog = document.getElementById('issue-dialog');
const issueForm = document.getElementById('issue-form');

// ==================== ビュー切り替え ====================
function showView(viewName) {
  Object.values(views).forEach((v) => v.classList.add('hidden'));
  views[viewName].classList.remove('hidden');
}

// ==================== ログイン ====================
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const employeeId = employeeIdInput.value.trim();
  if (!employeeId) return;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId }),
    });

    if (!res.ok) {
      const err = await res.json();
      alert(err.error);
      return;
    }

    state.currentUser = await res.json();
    userNameSpan.textContent = state.currentUser.name;
    showView('home');
    loadInstructions();
  } catch (err) {
    alert('サーバーに接続できません。');
    console.error(err);
  }
});

// ログアウト
document.getElementById('logout-btn').addEventListener('click', () => {
  state.currentUser = null;
  state.currentInstruction = null;
  employeeIdInput.value = '';
  showView('login');
});

// ==================== ホーム画面 ====================
async function loadInstructions() {
  try {
    const res = await fetch('/api/instructions');
    const instructions = await res.json();
    renderInstructionList(instructions);
  } catch (err) {
    instructionListEl.innerHTML = '<p class="empty-message">データの読み込みに失敗しました。</p>';
    console.error(err);
  }
}

function renderInstructionList(instructions) {
  if (instructions.length === 0) {
    instructionListEl.innerHTML = '<p class="empty-message">完了済みの作業しかありません。</p>';
    return;
  }

  instructionListEl.innerHTML = instructions.map((inst) => {
    const priorityClass = `priority-${inst.priority}`;
    const priorityLabel = { high: '高', medium: '中', low: '低' }[inst.priority] || inst.priority;
    return `
      <div class="instruction-card" data-id="${inst.id}">
        <h3>${escapeHtml(inst.title)}</h3>
        <div class="instruction-meta">
          <span>製品: ${escapeHtml(inst.product)}</span>
          <span>ライン: ${escapeHtml(inst.line)}</span>
          <span class="priority-badge ${priorityClass}">優先度: ${priorityLabel}</span>
        </div>
        <button class="btn btn-primary btn-start" data-id="${inst.id}">作業を開始する</button>
      </div>
    `;
  }).join('');

  // クリックイベントをセット（カード全体とボタン両方）
  instructionListEl.querySelectorAll('.instruction-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      startInstruction(card.dataset.id);
    });
  });

  instructionListEl.querySelectorAll('.btn-start').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      startInstruction(btn.dataset.id);
    });
  });
}

// ==================== ステップ実行画面 ====================
async function startInstruction(id) {
  try {
    // APIに作業開始を通知
    await fetch(`/api/instructions/${id}/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Employee-Id': state.currentUser.employeeId,
      },
    });

    // 詳細取得
    const res = await fetch(`/api/instructions/${id}`);
    state.currentInstruction = await res.json();
    state.currentStepIndex = 0;
    state.checkResults = {};
    renderExecutionView();
    showView('execution');
  } catch (err) {
    alert('作業指示の読み込みに失敗しました。');
    console.error(err);
  }
}

function renderExecutionView() {
  const inst = state.currentInstruction;
  instructionTitleEl.textContent = inst.title;
  renderStepIndicator();
  renderCurrentStep();
}

function renderStepIndicator() {
  const steps = state.currentInstruction.steps;
  stepIndicatorEl.innerHTML = steps.map((_, i) => {
    let cls = 'step-dot';
    if (i < state.currentStepIndex) cls += ' completed';
    if (i === state.currentStepIndex) cls += ' current';
    return `<div class="${cls}"></div>`;
  }).join('');
}

function renderCurrentStep() {
  const inst = state.currentInstruction;
  const step = inst.steps[state.currentStepIndex];
  const isLastStep = state.currentStepIndex === inst.steps.length - 1;
  const isFirstStep = state.currentStepIndex === 0;

  let html = `
    <div class="step-header">
      <h2>${step.stepNumber}. ${escapeHtml(step.title)}</h2>
      <p class="step-description">${escapeHtml(step.description)}</p>
    </div>
  `;

  // 部材リスト（あれば表示）
  if (step.partsList && step.partsList.length > 0) {
    html += `
      <div class="parts-list">
        <h4>必要な部材</h4>
        <ul>${step.partsList.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
      </div>
    `;
  }

  // チェックリスト
  html += '<div class="check-list">';
  step.checkItems.forEach((item, i) => {
    const key = `${state.currentStepIndex}-${i}`;
    const requiredClass = item.required ? 'required' : '';
    html += `
      <div class="check-item ${requiredClass}">
        <input type="checkbox" id="check-${key}" data-key="${key}">
        <label for="check-${key}">${escapeHtml(item.text)}</label>
      </div>
    `;
  });
  html += '</div>';

  // コメント必須ステップの場合
  if (step.requiresComment) {
    html += `
      <div class="comment-section">
        <label for="step-comment">このステップの備考</label>
        <textarea id="step-comment" placeholder="任意で記載してください"></textarea>
      </div>
    `;
  }

  // ナビゲーションボタン
  html += '<div class="step-nav">';

  // 左ボタン（前のステップ / ログアウト）
  if (isFirstStep) {
    html += `<button id="nav-back" class="btn btn-secondary">一覧に戻る</button>`;
  } else {
    html += `<button id="nav-back" class="btn btn-secondary">前のステップ</button>`;
  }

  // 右ボタン（次へ / 完了 / 異常報告）
  if (isLastStep) {
    html += `
      <div style="display:flex;gap:12px;">
        <button id="nav-issue" class="btn btn-issue">異常報告</button>
        <button id="nav-next" class="btn btn-primary">作業完了</button>
      </div>
    `;
  } else {
    html += `<button id="nav-next" class="btn btn-primary">次へ</button>`;
  }

  html += '</div>';

  stepContentEl.innerHTML = html;

  // チェックボックスの状態を復元
  Object.keys(state.checkResults).forEach((key) => {
    const cb = stepContentEl.querySelector(`#check-${key}`);
    if (cb) cb.checked = state.checkResults[key];
  });

  // イベントリスナー
  stepContentEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', () => {
      state.checkResults[cb.dataset.key] = cb.checked;
    });
  });

  document.getElementById('nav-back').addEventListener('click', () => {
    if (isFirstStep) {
      showView('home');
      loadInstructions();
    } else {
      state.currentStepIndex--;
      renderExecutionView();
    }
  });

  document.getElementById('nav-next').addEventListener('click', () => handleNextStep(isLastStep));

  const issueBtn = stepContentEl.querySelector('#nav-issue');
  if (issueBtn) {
    issueBtn.addEventListener('click', () => openIssueDialog());
  }
}

function handleNextStep(isLastStep) {
  const inst = state.currentInstruction;
  const step = inst.steps[state.currentStepIndex];

  // 必須チェック項目の判定
  const requiredItems = step.checkItems.filter((item) => item.required);
  let missing = [];

  requiredItems.forEach((item, i) => {
    const key = `${state.currentStepIndex}-${i}`;
    if (!state.checkResults[key]) {
      missing.push(item.text);
    }
  });

  if (missing.length > 0) {
    alert('必須チェック項目にチェックが入っていません。\n\n' + missing.join('\n'));
    return;
  }

  // コメント必須ステップの場合
  if (step.requiresComment) {
    const textarea = stepContentEl.querySelector('#step-comment');
    if (!textarea || !textarea.value.trim()) {
      alert('このステップは備考の記載が必須です。');
      return;
    }
  }

  // ステップ完了報告をAPIに送信
  const checkResultsArr = step.checkItems.map((item, i) => ({
    text: item.text,
    passed: state.checkResults[`${state.currentStepIndex}-${i}`] || false,
  }));

  const comment = step.requiresComment
    ? (stepContentEl.querySelector('#step-comment')?.value || '')
    : '';

  sendStepComplete(checkResultsArr, comment);

  if (isLastStep) {
    // 最終ステップ完了
    finishInstruction();
  } else {
    state.currentStepIndex++;
    renderExecutionView();
  }
}

async function sendStepComplete(checkResults, comment) {
  const inst = state.currentInstruction;
  try {
    await fetch(`/api/instructions/${inst.id}/complete-step`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Employee-Id': state.currentUser.employeeId,
      },
      body: JSON.stringify({
        stepNumber: inst.steps[state.currentStepIndex].stepNumber,
        checkResults,
        comment,
      }),
    });
  } catch (err) {
    console.error('ステップ完了報告に失敗:', err);
  }
}

async function finishInstruction() {
  const inst = state.currentInstruction;
  try {
    await fetch(`/api/instructions/${inst.id}/finish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Employee-Id': state.currentUser.employeeId,
      },
    });

    completionMessageEl.textContent = `"${inst.title}" の作業が完了しました。`;
    showView('completion');
  } catch (err) {
    alert('作業完了の報告に失敗しました。');
    console.error(err);
  }
}

// ホームに戻るボタン
document.getElementById('go-home-btn').addEventListener('click', () => {
  state.currentInstruction = null;
  showView('home');
  loadInstructions();
});

// ==================== 異常報告モーダル ====================
function openIssueDialog() {
  issueDialog.showModal();
}

document.getElementById('close-issue-dialog').addEventListener('click', () => {
  issueDialog.close();
});

issueForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const inst = state.currentInstruction;

  const issueType = document.getElementById('issue-type').value;
  const comment = document.getElementById('issue-comment').value;

  if (!issueType) {
    alert('種類を選択してください。');
    return;
  }

  try {
    await fetch(`/api/instructions/${inst.id}/report-issue`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Employee-Id': state.currentUser.employeeId,
      },
      body: JSON.stringify({
        stepNumber: inst.steps[state.currentStepIndex].stepNumber,
        issueType,
        comment,
      }),
    });

    alert('異常報告を記録しました。担当者にお知らせします。');
    issueDialog.close();
    issueForm.reset();
  } catch (err) {
    alert('異常報告に失敗しました。');
    console.error(err);
  }
});

// ==================== ユーティリティ ====================
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
