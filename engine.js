/**
 * Safe Scientific Calculator Calculation Engine
 * ---------------------------------------------
 * Pure, dependency-free expression evaluator using a custom tokenizer,
 * implicit-multiplication pass, and recursive-descent parser.
 *
 * Security: Does NOT use eval(), new Function(), or any dynamic code execution.
 * Compatibility: Works in both browsers (window.CalcEngine) and Node.js (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CalcEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_INPUT_LENGTH = 100;
  const MAX_FACTORIAL = 170; // 171! overflows IEEE-754 double to Infinity
  const ANGLE_MODES = Object.freeze(['DEG', 'RAD', 'GRAD']);
  const PRECISION_SIG_DIGITS = 12; // Exceeds the 10 significant digit requirement
  const SCI_UPPER_THRESHOLD = 1e10;
  const SCI_LOWER_THRESHOLD = 1e-6;
  const ZERO_SNAP_EPS = 1e-12;

  /**
   * Custom error class carrying a user-friendly category label.
   */
  class CalcError extends Error {
    constructor(type, message) {
      super(message);
      this.name = 'CalcError';
      this.type = type; // 'Syntax Error' | 'Math Error' | 'Domain Error' | 'Range Error'
    }
  }

  /** Supported single-argument and multi-argument named functions. */
  const FUNCTION_NAMES = new Set([
    'sin', 'cos', 'tan',
    'asin', 'acos', 'atan',
    'sinh', 'cosh', 'tanh',
    'log', 'ln',
    'sqrt', 'cbrt',
    'abs', 'exp', 'pow10',
    'yroot',
  ]);

  /** Named function aliases mapped to canonical names. */
  const FUNCTION_ALIASES = {
    'sin⁻¹': 'asin',
    'cos⁻¹': 'acos',
    'tan⁻¹': 'atan',
    arcsin: 'asin',
    arccos: 'acos',
    arctan: 'atan',
    lg: 'log',
  };

  /**
   * Convert an angle value from the active angle mode to radians.
   */
  function toRadians(value, mode) {
    if (mode === 'DEG') return (value * Math.PI) / 180;
    if (mode === 'GRAD') return (value * Math.PI) / 200;
    return value; // RAD
  }

  /**
   * Convert an angle value from radians to the active angle mode.
   */
  function fromRadians(radians, mode) {
    if (mode === 'DEG') return (radians * 180) / Math.PI;
    if (mode === 'GRAD') return (radians * 200) / Math.PI;
    return radians; // RAD
  }

  /**
   * Clean floating-point noise near zero and near exact integers.
   */
  function cleanFloat(value) {
    if (!Number.isFinite(value)) return value;
    if (Math.abs(value) < ZERO_SNAP_EPS) return 0;
    const rounded = Math.round(value);
    if (rounded !== 0 && Math.abs(value - rounded) < 1e-12 * Math.max(1, Math.abs(rounded))) {
      return rounded;
    }
    return value;
  }

  /**
   * Validate a computed result is finite and real.
   */
  function ensureFinite(value, contextMessage) {
    if (Number.isNaN(value)) {
      throw new CalcError('Domain Error', contextMessage || 'Result is undefined.');
    }
    if (!Number.isFinite(value)) {
      throw new CalcError('Range Error', 'Result is too large to represent.');
    }
    return value;
  }

  /**
   * Compute factorial n! for non-negative integers up to MAX_FACTORIAL.
   */
  function factorial(n) {
    if (!Number.isFinite(n)) {
      throw new CalcError('Domain Error', 'Factorial input must be a finite number.');
    }
    if (n < 0) {
      throw new CalcError('Domain Error', 'Factorial is not defined for negative numbers.');
    }
    if (Math.abs(n - Math.round(n)) > 1e-12) {
      throw new CalcError('Domain Error', 'Factorial requires a non-negative integer.');
    }
    const k = Math.round(n);
    if (k > MAX_FACTORIAL) {
      throw new CalcError('Range Error', `Factorial input too large (max ${MAX_FACTORIAL}!).`);
    }
    let result = 1;
    for (let i = 2; i <= k; i++) {
      result *= i;
    }
    return ensureFinite(result, 'Factorial overflow.');
  }

  /**
   * Compute the y-th root of x, handling real odd roots of negative numbers.
   */
  function nthRoot(degree, radicand) {
    if (degree === 0) {
      throw new CalcError('Domain Error', '0th root is undefined.');
    }
    if (radicand === 0) {
      if (degree < 0) {
        throw new CalcError('Math Error', 'Cannot divide by zero in root.');
      }
      return 0;
    }
    if (radicand < 0) {
      const roundedDeg = Math.round(degree);
      const isIntegerDeg = Math.abs(degree - roundedDeg) < 1e-12;
      if (isIntegerDeg && Math.abs(roundedDeg % 2) === 1) {
        return ensureFinite(-Math.pow(-radicand, 1 / roundedDeg));
      }
      throw new CalcError('Domain Error', 'Even or non-integer root of a negative number is not real.');
    }
    return ensureFinite(cleanFloat(Math.pow(radicand, 1 / degree)));
  }

  /**
   * Detect whether angle is an odd multiple of a right angle (where tan is undefined).
   */
  function isTangentPole(angle, mode) {
    if (mode === 'DEG') {
      const mod = ((angle % 180) + 180) % 180;
      return Math.abs(mod - 90) < 1e-10;
    }
    if (mode === 'GRAD') {
      const mod = ((angle % 200) + 200) % 200;
      return Math.abs(mod - 100) < 1e-10;
    }
    // RAD mode: check odd multiples of pi/2
    const k = angle / (Math.PI / 2);
    const nearest = Math.round(k);
    return Math.abs(nearest % 2) === 1 && Math.abs(k - nearest) < 1e-10;
  }

  /**
   * Evaluate a named function safely in the given angle mode.
   */
  function evaluateFunction(name, args, angleMode) {
    if (name === 'yroot') {
      if (args.length !== 2) {
        throw new CalcError('Syntax Error', 'yroot requires 2 arguments: yroot(y, x).');
      }
      return nthRoot(args[0], args[1]);
    }

    if (args.length !== 1) {
      throw new CalcError('Syntax Error', `${name}() expects 1 argument.`);
    }

    const x = args[0];
    let result;

    switch (name) {
      case 'sin':
        result = Math.sin(toRadians(x, angleMode));
        break;
      case 'cos':
        result = Math.cos(toRadians(x, angleMode));
        break;
      case 'tan':
        if (isTangentPole(x, angleMode)) {
          throw new CalcError('Domain Error', `tan is undefined at ${x} ${angleMode}.`);
        }
        result = Math.tan(toRadians(x, angleMode));
        break;
      case 'asin':
        if (x < -1 || x > 1) {
          throw new CalcError('Domain Error', 'sin⁻¹ input must be between -1 and 1.');
        }
        result = fromRadians(Math.asin(x), angleMode);
        break;
      case 'acos':
        if (x < -1 || x > 1) {
          throw new CalcError('Domain Error', 'cos⁻¹ input must be between -1 and 1.');
        }
        result = fromRadians(Math.acos(x), angleMode);
        break;
      case 'atan':
        result = fromRadians(Math.atan(x), angleMode);
        break;
      case 'sinh':
        result = Math.sinh(x);
        break;
      case 'cosh':
        result = Math.cosh(x);
        break;
      case 'tanh':
        result = Math.tanh(x);
        break;
      case 'log':
        if (x <= 0) {
          throw new CalcError('Domain Error', 'Logarithm of a non-positive number is undefined.');
        }
        result = Math.log10(x);
        break;
      case 'ln':
        if (x <= 0) {
          throw new CalcError('Domain Error', 'Natural log of a non-positive number is undefined.');
        }
        result = Math.log(x);
        break;
      case 'sqrt':
        if (x < 0) {
          throw new CalcError('Domain Error', 'Square root of a negative number is not real.');
        }
        result = Math.sqrt(x);
        break;
      case 'cbrt':
        result = Math.cbrt(x);
        break;
      case 'abs':
        result = Math.abs(x);
        break;
      case 'exp':
        result = Math.exp(x);
        break;
      case 'pow10':
        result = Math.pow(10, x);
        break;
      default:
        throw new CalcError('Syntax Error', `Unknown function "${name}".`);
    }

    return ensureFinite(cleanFloat(result), `${name}(${x}) is undefined.`);
  }

  /**
   * Tokenize a raw expression string into structured tokens.
   */
  function tokenize(rawInput) {
    // Normalize common mathematical Unicode characters to canonical forms
    const input = rawInput
      .replace(/[\u2212\u2013]/g, '-') // minus sign / en dash -> '-'
      .replace(/[\u00D7\u00B7]/g, '*') // × / · -> '*'
      .replace(/\u00F7/g, '/');        // ÷ -> '/'

    const tokens = [];
    let i = 0;

    while (i < input.length) {
      const ch = input[i];

      // Skip whitespace
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Degree symbol: ignored if user types e.g. sin(30°)
      if (ch === '°') {
        i++;
        continue;
      }

      // Number literal (integer, decimal, optional scientific notation like 1.5e-3)
      if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < input.length && /[0-9]/.test(input[i + 1]))) {
        let numStr = '';
        let hasDot = false;

        while (i < input.length && (/[0-9]/.test(input[i]) || input[i] === '.')) {
          if (input[i] === '.') {
            if (hasDot) {
              throw new CalcError('Syntax Error', 'Invalid number with multiple decimal points.');
            }
            hasDot = true;
          }
          numStr += input[i++];
        }

        // Check scientific notation exponent: e/E followed by optional +/- and digits
        if (i < input.length && (input[i] === 'e' || input[i] === 'E')) {
          const next = input[i + 1];
          const next2 = input[i + 2];
          const hasSignedDigits = (next === '+' || next === '-') && /[0-9]/.test(next2 || '');
          const hasUnsignedDigits = /[0-9]/.test(next || '');
          if (hasSignedDigits || hasUnsignedDigits) {
            numStr += input[i++];
            if (input[i] === '+' || input[i] === '-') {
              numStr += input[i++];
            }
            while (i < input.length && /[0-9]/.test(input[i])) {
              numStr += input[i++];
            }
          }
        }

        const value = Number(numStr);
        if (Number.isNaN(value)) {
          throw new CalcError('Syntax Error', `Invalid number "${numStr}".`);
        }
        tokens.push({ type: 'NUMBER', value });
        continue;
      }

      // Infix y-th root operator: ʸ√
      if (ch === 'ʸ' && input[i + 1] === '√') {
        tokens.push({ type: 'OP', value: 'yroot_op' });
        i += 2;
        continue;
      }

      // Prefix root symbols: √, ∛
      if (ch === '√' || ch === '∛') {
        tokens.push({ type: 'ROOT', value: ch });
        i++;
        continue;
      }

      // Constant π symbol
      if (ch === 'π') {
        tokens.push({ type: 'CONST', value: 'pi' });
        i++;
        continue;
      }

      // Postfix operators: !, %, ², ³
      if (ch === '!' || ch === '%' || ch === '²' || ch === '³') {
        tokens.push({ type: 'POSTFIX', value: ch });
        i++;
        continue;
      }

      // Binary / unary operators
      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
        tokens.push({ type: 'OP', value: ch });
        i++;
        continue;
      }

      // Parentheses and argument separator
      if (ch === '(') {
        tokens.push({ type: 'LPAREN', value: '(' });
        i++;
        continue;
      }
      if (ch === ')') {
        tokens.push({ type: 'RPAREN', value: ')' });
        i++;
        continue;
      }
      if (ch === ',') {
        tokens.push({ type: 'COMMA', value: ',' });
        i++;
        continue;
      }

      // Identifiers (functions like sin, sin⁻¹, log, ln, and constants like pi, e, Ans)
      if (/[a-zA-Z]/.test(ch)) {
        let ident = '';
        while (i < input.length && /[a-zA-Z0-9⁻¹]/.test(input[i])) {
          // Stop if '⁻' isn't part of '⁻¹'
          if (input[i] === '⁻' && input[i + 1] !== '¹') break;
          ident += input[i++];
        }

        const lower = ident.toLowerCase();

        // Constants
        if (lower === 'pi') {
          tokens.push({ type: 'CONST', value: 'pi' });
          continue;
        }
        if (lower === 'e') {
          tokens.push({ type: 'CONST', value: 'e' });
          continue;
        }
        if (lower === 'ans') {
          tokens.push({ type: 'CONST', value: 'ans' });
          continue;
        }

        // Functions (including aliases like sin⁻¹, arcsin)
        const canonical = FUNCTION_ALIASES[lower] || FUNCTION_ALIASES[ident] || lower;
        if (FUNCTION_NAMES.has(canonical)) {
          tokens.push({ type: 'FUNC', value: canonical });
          continue;
        }

        throw new CalcError('Syntax Error', `Unknown symbol "${ident}".`);
      }

      // Stray decimal point
      if (ch === '.') {
        throw new CalcError('Syntax Error', 'Invalid decimal point.');
      }

      throw new CalcError('Syntax Error', `Unexpected character "${ch}".`);
    }

    return insertImplicitMultiplication(tokens);
  }

  /**
   * Insert '*' between adjacent tokens where multiplication is implied, e.g.:
   * 2π, 2(3+4), (2+3)(4+5), 2sin(30), 2√9, πe, 2Ans, (5)2, 3!2
   */
  function insertImplicitMultiplication(tokens) {
    const result = [];

    function endsValue(tok) {
      return (
        tok.type === 'NUMBER' ||
        tok.type === 'CONST' ||
        tok.type === 'RPAREN' ||
        tok.type === 'POSTFIX'
      );
    }

    function startsValue(tok) {
      return (
        tok.type === 'NUMBER' ||
        tok.type === 'CONST' ||
        tok.type === 'LPAREN' ||
        tok.type === 'FUNC' ||
        tok.type === 'ROOT'
      );
    }

    for (let i = 0; i < tokens.length; i++) {
      const curr = tokens[i];
      if (result.length > 0) {
        const prev = result[result.length - 1];
        if (endsValue(prev) && startsValue(curr)) {
          result.push({ type: 'OP', value: '*' });
        }
      }
      result.push(curr);
    }

    return result;
  }

  /**
   * Parse and evaluate a tokenized expression using recursive descent.
   *
   * Grammar (lowest to highest precedence):
   *   expr     := addSub
   *   addSub   := mulDiv ( ('+' | '-') mulDiv )*
   *   mulDiv   := unary  ( ('*' | '/') unary )*
   *   unary    := ('+' | '-') unary | power
   *   power    := postfix ( ('^' | 'yroot_op') unary )?
   *   postfix  := rootPrefix ( '!' | '%' | '²' | '³' )*
   *   rootPref := ('√' | '∛') (unary | primary) | primary
   *   primary  := NUMBER | CONST | FUNC '(' argList ')' | '(' expr ')'
   */
  function parseAndEvaluate(tokens, angleMode, lastAnswer) {
    let pos = 0;

    function peek() {
      return tokens[pos] || null;
    }

    function consume() {
      return tokens[pos++];
    }

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
        left = ensureFinite(left);
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseUnary();
      while (peek() && peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parseUnary();
        if (op === '/') {
          if (right === 0) {
            throw new CalcError('Math Error', 'Cannot divide by zero.');
          }
          left = left / right;
        } else {
          left = left * right;
        }
        left = ensureFinite(left);
      }
      return left;
    }

    function parseUnary() {
      const tok = peek();
      if (tok && tok.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const val = parseUnary();
        return tok.value === '-' ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      const tok = peek();
      if (tok && tok.type === 'OP' && (tok.value === '^' || tok.value === 'yroot_op')) {
        const op = consume().value;
        const exponent = parseUnary(); // Right-associative and allows e.g. 2^-3
        if (op === 'yroot_op') {
          base = nthRoot(base, exponent);
        } else {
          if (base === 0 && exponent < 0) {
            throw new CalcError('Math Error', 'Cannot divide by zero (0 raised to a negative power).');
          }
          if (base < 0 && Math.abs(exponent - Math.round(exponent)) > 1e-12) {
            throw new CalcError('Domain Error', 'Negative base with fractional exponent is not real.');
          }
          base = ensureFinite(Math.pow(base, exponent));
        }
      }
      return base;
    }

    function parsePostfix() {
      let value = parseRootPrefix();
      while (peek() && peek().type === 'POSTFIX') {
        const op = consume().value;
        if (op === '!') {
          value = factorial(value);
        } else if (op === '%') {
          value = ensureFinite(value / 100);
        } else if (op === '²') {
          value = ensureFinite(Math.pow(value, 2));
        } else if (op === '³') {
          value = ensureFinite(Math.pow(value, 3));
        }
      }
      return value;
    }

    function parseRootPrefix() {
      const tok = peek();
      if (tok && tok.type === 'ROOT') {
        const rootSym = consume().value;
        // Allow √-4 and ∛-8 to parse cleanly and produce accurate results/errors
        let operand;
        if (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
          const sign = consume().value;
          const inner = parseRootPrefix();
          operand = sign === '-' ? -inner : inner;
        } else {
          operand = parseRootPrefix();
        }
        if (rootSym === '√') {
          return evaluateFunction('sqrt', [operand], angleMode);
        }
        return evaluateFunction('cbrt', [operand], angleMode);
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) {
        throw new CalcError('Syntax Error', 'Incomplete expression.');
      }

      if (tok.type === 'NUMBER') {
        consume();
        return tok.value;
      }

      if (tok.type === 'CONST') {
        consume();
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        if (tok.value === 'ans') {
          if (typeof lastAnswer !== 'number' || !Number.isFinite(lastAnswer)) {
            return 0;
          }
          return lastAnswer;
        }
      }

      if (tok.type === 'FUNC') {
        consume();
        const next = peek();
        if (!next || next.type !== 'LPAREN') {
          throw new CalcError('Syntax Error', `Expected "(" after function "${tok.value}".`);
        }
        consume(); // '('
        const args = [];
        if (!peek() || peek().type === 'RPAREN') {
          throw new CalcError('Syntax Error', `Missing argument for "${tok.value}()".`);
        }
        args.push(parseAddSub());
        while (peek() && peek().type === 'COMMA') {
          consume();
          args.push(parseAddSub());
        }
        if (!peek() || peek().type !== 'RPAREN') {
          throw new CalcError('Syntax Error', `Unclosed parenthesis in "${tok.value}()".`);
        }
        consume(); // ')'
        return evaluateFunction(tok.value, args, angleMode);
      }

      if (tok.type === 'LPAREN') {
        consume(); // '('
        if (peek() && peek().type === 'RPAREN') {
          throw new CalcError('Syntax Error', 'Empty parentheses "()" are invalid.');
        }
        const value = parseAddSub();
        if (!peek() || peek().type !== 'RPAREN') {
          throw new CalcError('Syntax Error', 'Unmatched opening parenthesis "(".');
        }
        consume(); // ')'
        return value;
      }

      if (tok.type === 'RPAREN') {
        throw new CalcError('Syntax Error', 'Unmatched closing parenthesis ")".');
      }

      throw new CalcError('Syntax Error', `Unexpected token "${tok.value}".`);
    }

    const result = parseAddSub();
    if (pos < tokens.length) {
      const leftover = tokens[pos];
      if (leftover.type === 'RPAREN') {
        throw new CalcError('Syntax Error', 'Unmatched closing parenthesis ")".');
      }
      throw new CalcError('Syntax Error', `Unexpected token "${leftover.value}".`);
    }

    return ensureFinite(cleanFloat(result));
  }

  /**
   * Format a finite numeric result with at least 10 significant digits (12 max),
   * switching to scientific notation for very large or very small numbers.
   */
  function formatResult(value) {
    if (!Number.isFinite(value)) {
      return 'Error';
    }
    const cleaned = cleanFloat(value);
    if (cleaned === 0) return '0';

    const abs = Math.abs(cleaned);
    if (abs >= SCI_UPPER_THRESHOLD || abs < SCI_LOWER_THRESHOLD) {
      const expStr = cleaned.toExponential(PRECISION_SIG_DIGITS - 1);
      // Trim trailing zeros in the mantissa: 1.25000000000e+12 -> 1.25e+12
      return expStr.replace(/\.?0+(e[+-]\d+)$/, '$1');
    }

    const fixed = Number(cleaned.toPrecision(PRECISION_SIG_DIGITS));
    return String(fixed);
  }

  /**
   * Public evaluation entry point.
   * Always returns a safe result object instead of throwing uncaught errors.
   *
   * @param {string} expression - Raw calculator expression.
   * @param {object} [options]
   * @param {'DEG'|'RAD'|'GRAD'} [options.angleMode='DEG']
   * @param {number} [options.ans=0]
   * @returns {{ ok: boolean, value?: number, formatted?: string, error?: string, errorType?: string }}
   */
  function evaluate(expression, options) {
    const opts = options || {};
    const angleMode = ANGLE_MODES.includes(opts.angleMode) ? opts.angleMode : 'DEG';
    const lastAnswer = typeof opts.ans === 'number' ? opts.ans : 0;

    if (typeof expression !== 'string') {
      return { ok: false, errorType: 'Syntax Error', error: 'Expression must be text.' };
    }

    const trimmed = expression.trim();
    if (trimmed.length === 0) {
      return { ok: false, errorType: 'Syntax Error', error: 'Enter an expression first.' };
    }

    if (expression.length > MAX_INPUT_LENGTH) {
      return {
        ok: false,
        errorType: 'Syntax Error',
        error: `Input exceeds maximum length of ${MAX_INPUT_LENGTH} characters.`,
      };
    }

    try {
      const tokens = tokenize(trimmed);
      if (tokens.length === 0) {
        return { ok: false, errorType: 'Syntax Error', error: 'Enter an expression first.' };
      }
      const value = parseAndEvaluate(tokens, angleMode, lastAnswer);
      return {
        ok: true,
        value,
        formatted: formatResult(value),
      };
    } catch (err) {
      if (err instanceof CalcError) {
        return { ok: false, errorType: err.type, error: err.message };
      }
      return { ok: false, errorType: 'Syntax Error', error: 'Invalid expression.' };
    }
  }

  return {
    MAX_INPUT_LENGTH,
    ANGLE_MODES,
    evaluate,
    formatResult,
    CalcError,
  };
});
