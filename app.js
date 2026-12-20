/**
 * Scientific Calculator UI Controller
 * -----------------------------------
 * Manages display state, button clicks, keyboard shortcuts, memory,
 * angle mode switching, and calculation history.
 *
 * All mathematical parsing and evaluation are delegated to CalcEngine (engine.js).
 */
(function () {
  'use strict';

  const MAX_HISTORY_ITEMS = 50;
  const MAX_LENGTH = window.CalcEngine.MAX_INPUT_LENGTH;

  // Multi-character tokens removed as a single unit by DEL (ordered longest first)
  const DELETE_TOKENS = [
    'pow10(',
    'asin(',
    'acos(',
    'atan(',
    'sinh(',
    'cosh(',
    'tanh(',
    'sin(',
    'cos(',
    'tan(',
    'log(',
    'exp(',
    'abs(',
    'ln(',
    '√(',
    '∛(',
    'ʸ√',
    'Ans',
  ];

  // Operators that continue from Ans right after pressing "="
  const CONTINUE_AFTER_EQUALS = new Set(['+', '−', '-', '×', '*', '÷', '/', '^', 'ʸ√', '²', '³', '!', '%']);

  // Application state (in-memory only; nothing is collected or transmitted)
  const state = {
    expression: '',
    lastAnswer: 0,
    lastExpressionPreview: '',
    lastFormattedResult: '0',
    justEvaluated: false,
    angleMode: 'DEG',
    memory: 0,
    hasMemory: false,
    errorMessage: '',
    errorType: '',
    history: [],
  };

  // Cached DOM references
  const dom = {
    modeBadge: document.getElementById('modeBadge'),
    memBadge: document.getElementById('memBadge'),
    expressionPreview: document.getElementById('expressionPreview'),
    charCounter: document.getElementById('charCounter'),
    expressionDisplay: document.getElementById('expressionDisplay'),
    resultDisplay: document.getElementById('resultDisplay'),
    errorDisplay: document.getElementById('errorDisplay'),
    modeButtons: document.querySelectorAll('.mode-btn'),
    historyList: document.getElementById('historyList'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  };

  /**
   * Render the current calculator state to the DOM.
   */
  function render() {
    const expr = state.expression;
    dom.expressionDisplay.textContent = expr.length > 0 ? expr : '0';
    dom.expressionPreview.textContent = state.lastExpressionPreview;
    dom.resultDisplay.textContent = `= ${state.lastFormattedResult}`;

    // Character counter with visual threshold cues
    dom.charCounter.textContent = `${expr.length} / ${MAX_LENGTH}`;
    dom.charCounter.classList.toggle('near-limit', expr.length >= 85 && expr.length < MAX_LENGTH);
    dom.charCounter.classList.toggle('at-limit', expr.length >= MAX_LENGTH);

    // Angle mode indicator and button active states
    dom.modeBadge.textContent = state.angleMode;
    dom.modeButtons.forEach((btn) => {
      const isActive = btn.dataset.mode === state.angleMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    // Memory badge
    if (state.hasMemory) {
      dom.memBadge.hidden = false;
      dom.memBadge.textContent = `M: ${window.CalcEngine.formatResult(state.memory)}`;
    } else {
      dom.memBadge.hidden = true;
    }

    // Error banner
    if (state.errorMessage) {
      dom.errorDisplay.hidden = false;
      dom.errorDisplay.textContent = state.errorType
        ? `${state.errorType}: ${state.errorMessage}`
        : state.errorMessage;
    } else {
      dom.errorDisplay.hidden = true;
      dom.errorDisplay.textContent = '';
    }
  }

  /**
   * Render the calculation history list safely using textContent.
   */
  function renderHistory() {
    dom.historyList.innerHTML = '';

    if (state.history.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'history-empty';
      empty.textContent = 'No calculations yet.';
      dom.historyList.appendChild(empty);
      return;
    }

    state.history.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'history-item';

      const exprBtn = document.createElement('button');
      exprBtn.type = 'button';
      exprBtn.className = 'history-expr-btn';
      exprBtn.title = 'Click to reload this expression';

      const modeTag = document.createElement('span');
      modeTag.className = 'history-mode-tag';
      modeTag.textContent = item.angleMode;

      const exprText = document.createElement('span');
      exprText.textContent = item.expression;

      exprBtn.appendChild(modeTag);
      exprBtn.appendChild(exprText);
      exprBtn.addEventListener('click', () => {
        clearError();
        state.expression = item.expression;
        state.justEvaluated = false;
        render();
      });

      const resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'history-res-btn';
      resBtn.textContent = `= ${item.formatted}`;
      resBtn.title = 'Click to reuse this result';
      resBtn.addEventListener('click', () => {
        insertText(item.formatted);
      });

      li.appendChild(exprBtn);
      li.appendChild(resBtn);
      dom.historyList.appendChild(li);
    });
  }

  function showError(type, message) {
    state.errorType = type;
    state.errorMessage = message;
    render();
  }

  function clearError() {
    state.errorType = '';
    state.errorMessage = '';
  }

  /**
   * Append a token/text chunk to the expression while enforcing the 100-char limit.
   */
  function insertText(text) {
    clearError();

    if (state.justEvaluated) {
      if (CONTINUE_AFTER_EQUALS.has(text)) {
        state.expression = 'Ans';
      } else {
        state.expression = '';
      }
      state.justEvaluated = false;
    }

    if (state.expression.length + text.length > MAX_LENGTH) {
      showError('Input Limit', `Maximum length of ${MAX_LENGTH} characters reached.`);
      return;
    }

    state.expression += text;
    render();
  }

  /**
   * Evaluate the current expression using the safe CalcEngine.
   */
  function evaluateCurrent() {
    clearError();

    const expr = state.expression.trim();
    if (expr.length === 0) {
      showError('Syntax Error', 'Enter an expression first.');
      return;
    }

    const result = window.CalcEngine.evaluate(expr, {
      angleMode: state.angleMode,
      ans: state.lastAnswer,
    });

    if (!result.ok) {
      showError(result.errorType, result.error);
      return;
    }

    state.lastAnswer = result.value;
    state.lastFormattedResult = result.formatted;
    state.lastExpressionPreview = `${expr} =`;
    state.justEvaluated = true;

    // Prepend to history (bounded length)
    state.history.unshift({
      expression: expr,
      value: result.value,
      formatted: result.formatted,
      angleMode: state.angleMode,
    });
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history.pop();
    }

    renderHistory();
    render();
  }

  /**
   * Backspace (DEL): removes whole function tokens like sin( or Ans when possible.
   */
  function handleDelete() {
    clearError();
    if (state.expression.length === 0) return;

    if (state.justEvaluated) {
      state.justEvaluated = false;
    }

    for (const token of DELETE_TOKENS) {
      if (state.expression.endsWith(token)) {
        state.expression = state.expression.slice(0, -token.length);
        render();
        return;
      }
    }

    state.expression = state.expression.slice(0, -1);
    render();
  }

  /**
   * Clear (C): clears the current input line / error while keeping Ans and history.
   */
  function handleClear() {
    clearError();
    state.expression = '';
    state.justEvaluated = false;
    render();
  }

  /**
   * All Clear (AC): resets expression, result display, preview, and Ans.
   * Memory and History are preserved (clearable via MC and History Clear).
   */
  function handleAllClear() {
    clearError();
    state.expression = '';
    state.lastAnswer = 0;
    state.lastFormattedResult = '0';
    state.lastExpressionPreview = '';
    state.justEvaluated = false;
    render();
  }

  /**
   * Reciprocal (1/x): wraps current expression or inserts 1÷(.
   */
  function handleReciprocal() {
    clearError();
    if (state.expression.length === 0) {
      insertText('1÷(');
      return;
    }

    const wrapped = state.justEvaluated
      ? '1÷(Ans)'
      : `1÷(${state.expression})`;

    if (wrapped.length > MAX_LENGTH) {
      showError('Input Limit', `Maximum length of ${MAX_LENGTH} characters reached.`);
      return;
    }

    state.expression = wrapped;
    state.justEvaluated = false;
    render();
  }

  /**
   * Toggle sign (±): negates the current expression or inserts a leading minus.
   */
  function handleNegate() {
    clearError();
    if (state.expression.length === 0) {
      insertText('−');
      return;
    }

    if (state.justEvaluated) {
      state.expression = '−Ans';
      state.justEvaluated = false;
      render();
      return;
    }

    if (state.expression.startsWith('−(') && state.expression.endsWith(')')) {
      state.expression = state.expression.slice(2, -1);
    } else if (state.expression.startsWith('−') && /^[0-9.]+$/.test(state.expression.slice(1))) {
      state.expression = state.expression.slice(1);
    } else if (/^[0-9.]+$/.test(state.expression)) {
      if (state.expression.length + 1 > MAX_LENGTH) {
        showError('Input Limit', `Maximum length of ${MAX_LENGTH} characters reached.`);
        return;
      }
      state.expression = `−${state.expression}`;
    } else {
      const wrapped = `−(${state.expression})`;
      if (wrapped.length > MAX_LENGTH) {
        showError('Input Limit', `Maximum length of ${MAX_LENGTH} characters reached.`);
        return;
      }
      state.expression = wrapped;
    }
    render();
  }

  /**
   * Helper to get the numeric value for M+ / M− operations.
   */
  function getValueForMemory() {
    const expr = state.expression.trim();
    if (expr.length === 0 || state.justEvaluated) {
      return { ok: true, value: state.lastAnswer };
    }
    return window.CalcEngine.evaluate(expr, {
      angleMode: state.angleMode,
      ans: state.lastAnswer,
    });
  }

  function handleMemoryAdd(sign) {
    clearError();
    const res = getValueForMemory();
    if (!res.ok) {
      showError(res.errorType, res.error);
      return;
    }
    const nextMemory = state.memory + sign * res.value;
    if (!Number.isFinite(nextMemory)) {
      showError('Range Error', 'Memory overflow.');
      return;
    }
    state.memory = nextMemory;
    state.hasMemory = true;
    state.lastAnswer = res.value;
    state.lastFormattedResult = window.CalcEngine.formatResult(res.value);
    state.justEvaluated = true;
    render();
  }

  function handleMemoryRecall() {
    clearError();
    const memStr = window.CalcEngine.formatResult(state.memory);
    insertText(memStr);
  }

  function handleMemoryClear() {
    clearError();
    state.memory = 0;
    state.hasMemory = false;
    render();
  }

  /**
   * Switch angle mode (DEG / RAD / GRAD).
   */
  function setAngleMode(mode) {
    if (!window.CalcEngine.ANGLE_MODES.includes(mode)) return;
    state.angleMode = mode;
    render();
  }

  /**
   * Route named button actions.
   */
  function handleAction(action) {
    switch (action) {
      case 'equals':
        evaluateCurrent();
        break;
      case 'del':
        handleDelete();
        break;
      case 'clear':
        handleClear();
        break;
      case 'allclear':
        handleAllClear();
        break;
      case 'reciprocal':
        handleReciprocal();
        break;
      case 'negate':
        handleNegate();
        break;
      case 'mplus':
        handleMemoryAdd(1);
        break;
      case 'mminus':
        handleMemoryAdd(-1);
        break;
      case 'mr':
        handleMemoryRecall();
        break;
      case 'mc':
        handleMemoryClear();
        break;
      default:
        break;
    }
  }

  /**
   * Keyboard input mapping.
   */
  const KEY_SHORTCUTS = {
    s: 'sin(',
    c: 'cos(',
    t: 'tan(',
    l: 'log(',
    n: 'ln(',
    p: 'π',
    r: '√(',
    a: 'Ans',
    q: '²',
  };

  function handleKeyDown(event) {
    // Allow native browser shortcuts (Ctrl+C, Ctrl+R, etc.)
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;

    if (key === 'Enter' || key === '=') {
      event.preventDefault();
      evaluateCurrent();
      return;
    }

    if (key === 'Backspace') {
      event.preventDefault();
      handleDelete();
      return;
    }

    if (key === 'Escape') {
      event.preventDefault();
      if (event.shiftKey) {
        handleAllClear();
      } else {
        handleClear();
      }
      return;
    }

    if (key === 'Delete') {
      event.preventDefault();
      handleClear();
      return;
    }

    // Digits & basic symbols
    if (/^[0-9.()^!%+]$/.test(key)) {
      event.preventDefault();
      insertText(key);
      return;
    }

    if (key === '-') {
      event.preventDefault();
      insertText('−');
      return;
    }

    if (key === '*') {
      event.preventDefault();
      insertText('×');
      return;
    }

    if (key === '/') {
      event.preventDefault();
      insertText('÷');
      return;
    }

    if (key === 'e' || key === 'E') {
      event.preventDefault();
      insertText('e');
      return;
    }

    const shortcut = KEY_SHORTCUTS[key.toLowerCase()];
    if (shortcut) {
      event.preventDefault();
      insertText(shortcut);
    }
  }

  // Bind event listeners
  document.querySelectorAll('.key, .mem-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.insert !== undefined) {
        insertText(btn.dataset.insert);
      } else if (btn.dataset.action) {
        handleAction(btn.dataset.action);
      }
      btn.blur(); // Prevent Enter key from re-triggering the clicked button
    });
  });

  dom.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setAngleMode(btn.dataset.mode);
      btn.blur();
    });
  });

  dom.clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    renderHistory();
  });

  document.addEventListener('keydown', handleKeyDown);

  // Initial render
  renderHistory();
  render();
})();
