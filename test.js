/**
 * Automated Test Suite for CalcEngine (engine.js)
 * Run with: node test.js
 */
'use strict';

const assert = require('assert');
const { evaluate, formatResult, MAX_INPUT_LENGTH } = require('./engine.js');

let passed = 0;
let failed = 0;

function checkValue(desc, expr, expected, options = {}, tol = 1e-10) {
  const res = evaluate(expr, options);
  if (!res.ok) {
    console.error(`FAIL [${desc}]: "${expr}" returned error (${res.errorType}: ${res.error})`);
    failed++;
    return;
  }
  const diff = Math.abs(res.value - expected);
  const scale = Math.max(1, Math.abs(expected));
  if (diff > tol * scale) {
    console.error(`FAIL [${desc}]: "${expr}" => ${res.value} (formatted: ${res.formatted}), expected ${expected}`);
    failed++;
    return;
  }
  passed++;
}

function checkFormatted(desc, expr, expectedStr, options = {}) {
  const res = evaluate(expr, options);
  if (!res.ok) {
    console.error(`FAIL [${desc}]: "${expr}" returned error (${res.errorType}: ${res.error})`);
    failed++;
    return;
  }
  if (res.formatted !== expectedStr) {
    console.error(`FAIL [${desc}]: "${expr}" formatted as "${res.formatted}", expected "${expectedStr}"`);
    failed++;
    return;
  }
  passed++;
}

function checkError(desc, expr, expectedType, options = {}) {
  const res = evaluate(expr, options);
  if (res.ok) {
    console.error(`FAIL [${desc}]: "${expr}" unexpectedly succeeded with ${res.formatted}`);
    failed++;
    return;
  }
  if (expectedType && res.errorType !== expectedType) {
    console.error(`FAIL [${desc}]: "${expr}" returned errorType "${res.errorType}" (${res.error}), expected "${expectedType}"`);
    failed++;
    return;
  }
  passed++;
}

// 1. Basic arithmetic & BODMAS / PEMDAS
checkValue('addition', '2+3', 5);
checkValue('subtraction unicode', '10−4', 6);
checkValue('multiplication unicode', '6×7', 42);
checkValue('division unicode', '20÷4', 5);
checkValue('decimals', '0.1+0.2', 0.3);
checkValue('BODMAS precedence', '2+3×4^2', 50);
checkValue('parentheses override', '(2+3)×4', 20);
checkValue('nested parentheses', '((2+3)×(4+1))÷5', 5);
checkValue('unary minus with power', '-5^2', -25);
checkValue('parenthesized negative square', '(-5)^2', 25);
checkValue('negative exponent', '2^-3', 0.125);
checkValue('right-associative power', '2^3^2', 512);
checkValue('implicit multiplication', '2(3+4)', 14);
checkValue('implicit multiplication with pi', '2π', 2 * Math.PI);
checkValue('implicit multiplication with func', '2sin(30)', 1, { angleMode: 'DEG' });

// 2. Trigonometric & inverse trig (DEG / RAD / GRAD)
checkFormatted('sin(30°) = 0.5', 'sin(30)', '0.5', { angleMode: 'DEG' });
checkFormatted('sin(30° symbol) = 0.5', 'sin(30°)', '0.5', { angleMode: 'DEG' });
checkFormatted('cos(60°) = 0.5', 'cos(60)', '0.5', { angleMode: 'DEG' });
checkFormatted('cos(90°) = 0', 'cos(90)', '0', { angleMode: 'DEG' });
checkFormatted('tan(45°) = 1', 'tan(45)', '1', { angleMode: 'DEG' });
checkFormatted('sin(π/2) RAD = 1', 'sin(π/2)', '1', { angleMode: 'RAD' });
checkFormatted('cos(π) RAD = -1', 'cos(π)', '-1', { angleMode: 'RAD' });
checkFormatted('sin(100) GRAD = 1', 'sin(100)', '1', { angleMode: 'GRAD' });
checkFormatted('asin(0.5) DEG = 30', 'asin(0.5)', '30', { angleMode: 'DEG' });
checkFormatted('acos(0.5) DEG = 60', 'acos(0.5)', '60', { angleMode: 'DEG' });
checkFormatted('atan(1) DEG = 45', 'atan(1)', '45', { angleMode: 'DEG' });
checkValue('asin(1) RAD = π/2', 'asin(1)', Math.PI / 2, { angleMode: 'RAD' });
checkFormatted('atan(1) GRAD = 50', 'atan(1)', '50', { angleMode: 'GRAD' });
checkFormatted('sin⁻¹ alias', 'sin⁻¹(0.5)', '30', { angleMode: 'DEG' });

// 3. Hyperbolic functions
checkFormatted('sinh(0) = 0', 'sinh(0)', '0');
checkFormatted('cosh(0) = 1', 'cosh(0)', '1');
checkFormatted('tanh(0) = 0', 'tanh(0)', '0');
checkValue('sinh(1)', 'sinh(1)', Math.sinh(1));
checkValue('cosh(1)', 'cosh(1)', Math.cosh(1));
checkValue('tanh(1)', 'tanh(1)', Math.tanh(1));

// 4. Logarithms & exponentials
checkFormatted('log(1000) = 3', 'log(1000)', '3');
checkFormatted('log(1) = 0', 'log(1)', '0');
checkFormatted('ln(e) = 1', 'ln(e)', '1');
checkFormatted('ln(1) = 0', 'ln(1)', '0');
checkValue('exp(2)', 'exp(2)', Math.exp(2));
checkValue('e^2', 'e^2', Math.exp(2));
checkFormatted('pow10(3) = 1000', 'pow10(3)', '1000');
checkFormatted('10^3 = 1000', '10^3', '1000');

// 5. Powers, roots, factorial, reciprocal, abs, percentage
checkFormatted('x²', '7²', '49');
checkFormatted('x³', '3³', '27');
checkFormatted('x^y', '2^10', '1024');
checkFormatted('√144 = 12', '√144', '12');
checkFormatted('√(144) = 12', '√(144)', '12');
checkFormatted('∛27 = 3', '∛27', '3');
checkFormatted('∛(-8) = -2', '∛(-8)', '-2');
checkFormatted('3ʸ√27 = 3', '3ʸ√27', '3');
checkFormatted('4ʸ√16 = 2', '4ʸ√16', '2');
checkFormatted('3ʸ√(-8) = -2', '3ʸ√(-8)', '-2');
checkFormatted('yroot(3, 64) = 4', 'yroot(3, 64)', '4');
checkFormatted('5! = 120', '5!', '120');
checkFormatted('0! = 1', '0!', '1');
checkFormatted('reciprocal 1÷4', '1÷4', '0.25');
checkFormatted('abs(-42.5)', 'abs(-42.5)', '42.5');
checkFormatted('percentage 50%', '50%', '0.5');
checkFormatted('percentage in product', '200×15%', '30');

// 6. Constants & Ans
checkValue('pi constant', 'π', Math.PI);
checkValue('e constant', 'e', Math.E);
checkValue('Ans reuse', 'Ans×2+5', 25, { ans: 10 });

// 7. Scientific notation & precision (>= 10 significant digits)
checkFormatted('very large number sci notation', '10^12', '1e+12');
checkFormatted('very small number sci notation', '10^-8', '1e-8');
assert.strictEqual(formatResult(1.23456789012e15), '1.23456789012e+15');
passed++;
assert.ok(formatResult(Math.PI).replace('.', '').length >= 10, 'pi should display >= 10 sig digits');
passed++;
checkValue('input scientific literal', '1.5e-3 + 2.5e-3', 0.004);

// 8. Input validation & error handling (never crash)
checkError('divide by zero', '1÷0', 'Math Error');
checkError('divide by expression zero', '10/(5-5)', 'Math Error');
checkError('log(-1)', 'log(-1)', 'Domain Error');
checkError('log(0)', 'log(0)', 'Domain Error');
checkError('ln(0)', 'ln(0)', 'Domain Error');
checkError('ln(-5)', 'ln(-5)', 'Domain Error');
checkError('sqrt(-4)', '√(-4)', 'Domain Error');
checkError('sqrt(-4) no parens', '√-4', 'Domain Error');
checkError('even y-th root of negative', '2ʸ√(-9)', 'Domain Error');
checkError('0th root', '0ʸ√8', 'Domain Error');
checkError('tan(90°)', 'tan(90)', 'Domain Error', { angleMode: 'DEG' });
checkError('tan(π/2) RAD', 'tan(π/2)', 'Domain Error', { angleMode: 'RAD' });
checkError('tan(100) GRAD', 'tan(100)', 'Domain Error', { angleMode: 'GRAD' });
checkError('asin(2)', 'asin(2)', 'Domain Error');
checkError('acos(-1.5)', 'acos(-1.5)', 'Domain Error');
checkError('negative factorial', '(-3)!', 'Domain Error');
checkError('fractional factorial', '2.5!', 'Domain Error');
checkError('factorial overflow', '171!', 'Range Error');
checkError('0 to negative power', '0^-1', 'Math Error');
checkError('unmatched opening paren', '(2+3', 'Syntax Error');
checkError('unmatched closing paren', '2+3)', 'Syntax Error');
checkError('empty parens', '()', 'Syntax Error');
checkError('trailing operator', '5+', 'Syntax Error');
checkError('missing function arg', 'sin()', 'Syntax Error');
checkError('unknown symbol / injection attempt', 'alert(1)', 'Syntax Error');
checkError('empty input', '   ', 'Syntax Error');
checkError('exceeds max input length', '1'.repeat(MAX_INPUT_LENGTH + 1), 'Syntax Error');
checkError('invalid decimal', '1.2.3', 'Syntax Error');

// 9. Exact boundary: 100-character valid expression succeeds
const valid100 = '1+'.repeat(49) + '10';
assert.strictEqual(valid100.length, 100);
checkValue('100-char valid expression', valid100, 59);

// 10. Performance check: results returned well within 1 second
const start = Date.now();
for (let i = 0; i < 500; i++) {
  evaluate('sin(30)+cos(60)+log(1000)+ln(e)+5!+√144', { angleMode: 'DEG' });
}
const elapsed = Date.now() - start;
assert.ok(elapsed < 1000, `500 evaluations took ${elapsed}ms, expected < 1000ms`);
passed++;

console.log(`Tests completed: ${passed} passed, ${failed} failed (500-eval batch: ${elapsed}ms).`);
if (failed > 0) {
  process.exit(1);
}
