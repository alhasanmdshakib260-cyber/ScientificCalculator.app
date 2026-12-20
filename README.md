# Scientific Calculator

A clean, dependency-free **Scientific Calculator** built with HTML, CSS, and JavaScript. All math parsing and evaluation live in a separate, safe expression engine ([engine.js](engine.js)) that uses a custom tokenizer and recursive-descent parser — **never `eval()`**.

Runs completely offline in your browser. No data is collected or transmitted anywhere.

## Project Structure

- [index.html](index.html) — Semantic calculator layout, status badges, keypad, and history panel.
- [styles.css](styles.css) — High-contrast, responsive styling with large readable buttons.
- [engine.js](engine.js) — Standalone calculation engine (`DEG`/`RAD`/`GRAD`, safe parser, scientific notation, error handling).
- [app.js](app.js) — UI controller (display, memory, history, button/keyboard handling).
- [test.js](test.js) — Automated Node.js test suite covering features, precision, and error cases.

## How to Run

### Run the app
Open `index.html` directly in any modern web browser (no build step or server required).

### Run the automated tests
If you have Node.js installed:

```bash
node test.js
```

## Keyboard Shortcuts

| Keys | Action |
| --- | --- |
| `0–9`, `.`, `+`, `-`, `*`, `/`, `(`, `)`, `^`, `!`, `%` | Insert digits & operators |
| `Enter` or `=` | Evaluate expression |
| `Backspace` | Delete last token (`DEL`) |
| `Esc` / `Delete` | Clear entry (`C`) |
| `Shift + Esc` | All Clear (`AC`) |
| `s` / `c` / `t` | `sin(` / `cos(` / `tan(` |
| `l` / `n` | `log(` / `ln(` |
| `p` / `e` | `π` / `e` |
| `r` | `√(` |
| `a` | `Ans` |
| `q` | `²` |

## Example Test Cases

| Expression | Angle Mode | Expected Result |
| --- | --- | --- |
| `sin(30)` | `DEG` | `0.5` |
| `ln(e)` | any | `1` |
| `5!` | any | `120` |
| `√144` | any | `12` |
| `3ʸ√27` | any | `3` |
| `10^12` | any | `1e+12` |
| `10^-8` | any | `1e-8` |
| `1÷0` | any | `Math Error: Cannot divide by zero.` |
| `log(-1)` | any | `Domain Error: Logarithm of a non-positive number is undefined.` |
| `tan(90)` | `DEG` | `Domain Error: tan is undefined at 90 DEG.` |
