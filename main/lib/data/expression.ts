import Decimal from "decimal.js";
import {
  MAX_EXPR_DEPTH,
  MAX_EXPR_TOKENS,
  type ColumnType,
  type DataRow,
  type DataValue,
  type StructuredToolError,
} from "./types";

type TokenType =
  | "number"
  | "string"
  | "boolean"
  | "null"
  | "ident"
  | "op"
  | "lparen"
  | "rparen"
  | "comma"
  | "eof";

type Token = {
  type: TokenType;
  value: string;
};

export type ExprNode =
  | { kind: "literal"; value: DataValue }
  | { kind: "ident"; name: string }
  | { kind: "unary"; op: "-" | "not"; operand: ExprNode }
  | { kind: "binary"; op: string; left: ExprNode; right: ExprNode }
  | { kind: "call"; fn: string; args: ExprNode[] };

const ALLOWED_FUNCTIONS = new Set([
  "if",
  "coalesce",
  "round",
  "abs",
  "floor",
  "ceil",
  "days_between",
  "hari_antar",
  "month",
  "bulan",
  "year",
  "lower",
  "upper",
  "contains",
  "concat",
]);

const TWO_CHAR_OPS = new Set(["==", "!=", "<>", "<=", ">="]);
const SINGLE_CHAR_OPS = new Set(["+", "-", "*", "/", "=", "<", ">"]);

function tokenize(input: string): { ok: true; tokens: Token[] } | StructuredToolError {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (tokens.length >= MAX_EXPR_TOKENS) {
      return {
        ok: false,
        code: "INVALID_EXPRESSION",
        message: `Expression exceeds maximum token limit (${MAX_EXPR_TOKENS}).`,
      };
    }

    if (ch === "(") {
      tokens.push({ type: "lparen", value: ch });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen", value: ch });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma", value: ch });
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      let str = "";
      i += 1;
      let closed = false;
      while (i < input.length) {
        if (input[i] === "\\" && i + 1 < input.length) {
          str += input[i + 1];
          i += 2;
          continue;
        }
        if (input[i] === quote) {
          closed = true;
          i += 1;
          break;
        }
        str += input[i];
        i += 1;
      }
      if (!closed) {
        return {
          ok: false,
          code: "INVALID_EXPRESSION",
          message: "Unterminated string literal in expression.",
        };
      }
      tokens.push({ type: "string", value: str });
      continue;
    }

    const two = input.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: "op", value: two === "==" ? "=" : two === "<>" ? "!=" : two });
      i += 2;
      continue;
    }

    if (SINGLE_CHAR_OPS.has(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }

    if (/\d/.test(ch)) {
      let numStr = "";
      while (i < input.length && /[\d.]/.test(input[i])) {
        numStr += input[i];
        i += 1;
      }
      if ((numStr.match(/\./g) ?? []).length > 1 || Number.isNaN(Number(numStr))) {
        return {
          ok: false,
          code: "INVALID_EXPRESSION",
          message: `Invalid numeric literal "${numStr}".`,
        };
      }
      tokens.push({ type: "number", value: numStr });
      continue;
    }

    // Backtick-quoted identifiers allow column names containing spaces or hyphens.
    if (ch === "`") {
      let ident = "";
      i += 1;
      let closed = false;
      while (i < input.length) {
        if (input[i] === "`") {
          closed = true;
          i += 1;
          break;
        }
        ident += input[i];
        i += 1;
      }
      if (!closed || !ident.trim()) {
        return {
          ok: false,
          code: "INVALID_EXPRESSION",
          message: "Invalid backtick-quoted column identifier.",
        };
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < input.length && /[a-zA-Z0-9_.]/.test(input[i])) {
        ident += input[i];
        i += 1;
      }
      const lower = ident.toLowerCase();
      if (lower === "and" || lower === "or" || lower === "not") {
        tokens.push({ type: "op", value: lower });
      } else if (lower === "true" || lower === "false") {
        tokens.push({ type: "boolean", value: lower });
      } else if (lower === "null") {
        tokens.push({ type: "null", value: "null" });
      } else {
        tokens.push({ type: "ident", value: ident });
      }
      continue;
    }

    return {
      ok: false,
      code: "INVALID_EXPRESSION",
      message: `Unexpected character "${ch}" in expression.`,
    };
  }

  tokens.push({ type: "eof", value: "" });
  return { ok: true, tokens };
}

export function parseExpression(
  input: string,
): { ok: true; ast: ExprNode } | StructuredToolError {
  const lexed = tokenize(input);
  if (!lexed.ok) return lexed;
  const tokens = lexed.tokens;
  let pos = 0;

  const peek = () => tokens[pos] ?? { type: "eof" as const, value: "" };
  const consume = () => tokens[pos++] ?? { type: "eof" as const, value: "" };

  const parseOr = (depth: number): ExprNode => {
    if (depth > MAX_EXPR_DEPTH) throw new Error(`Expression nesting exceeds ${MAX_EXPR_DEPTH}.`);
    let left = parseAnd(depth);
    while (peek().type === "op" && peek().value === "or") {
      consume();
      const right = parseAnd(depth);
      left = { kind: "binary", op: "or", left, right };
    }
    return left;
  };

  const parseAnd = (depth: number): ExprNode => {
    let left = parseNot(depth);
    while (peek().type === "op" && peek().value === "and") {
      consume();
      const right = parseNot(depth);
      left = { kind: "binary", op: "and", left, right };
    }
    return left;
  };

  const parseNot = (depth: number): ExprNode => {
    if (peek().type === "op" && peek().value === "not") {
      consume();
      return { kind: "unary", op: "not", operand: parseNot(depth + 1) };
    }
    return parseComparison(depth);
  };

  const parseComparison = (depth: number): ExprNode => {
    let left = parseAdditive(depth);
    while (
      peek().type === "op" &&
      ["=", "!=", "<", "<=", ">", ">="].includes(peek().value)
    ) {
      const op = consume().value;
      const right = parseAdditive(depth);
      left = { kind: "binary", op, left, right };
    }
    return left;
  };

  const parseAdditive = (depth: number): ExprNode => {
    let left = parseMultiplicative(depth);
    while (peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseMultiplicative(depth);
      left = { kind: "binary", op, left, right };
    }
    return left;
  };

  const parseMultiplicative = (depth: number): ExprNode => {
    let left = parseUnary(depth);
    while (peek().type === "op" && (peek().value === "*" || peek().value === "/")) {
      const op = consume().value;
      const right = parseUnary(depth);
      left = { kind: "binary", op, left, right };
    }
    return left;
  };

  const parseUnary = (depth: number): ExprNode => {
    if (depth > MAX_EXPR_DEPTH) throw new Error(`Expression nesting exceeds ${MAX_EXPR_DEPTH}.`);
    if (peek().type === "op" && peek().value === "-") {
      consume();
      return { kind: "unary", op: "-", operand: parseUnary(depth + 1) };
    }
    return parsePrimary(depth);
  };

  const parsePrimary = (depth: number): ExprNode => {
    const tok = peek();
    if (tok.type === "number") {
      consume();
      return { kind: "literal", value: Number(tok.value) };
    }
    if (tok.type === "string") {
      consume();
      return { kind: "literal", value: tok.value };
    }
    if (tok.type === "boolean") {
      consume();
      return { kind: "literal", value: tok.value === "true" };
    }
    if (tok.type === "null") {
      consume();
      return { kind: "literal", value: null };
    }
    if (tok.type === "lparen") {
      consume();
      const expr = parseOr(depth + 1);
      if (peek().type !== "rparen") {
        throw new Error("Missing closing parenthesis in expression.");
      }
      consume();
      return expr;
    }
    if (tok.type === "ident") {
      consume();
      if (peek().type === "lparen") {
        const fnName = tok.value.toLowerCase();
        if (!ALLOWED_FUNCTIONS.has(fnName)) {
          throw new Error(`Function "${tok.value}" is not allowed in expressions.`);
        }
        consume();
        const args: ExprNode[] = [];
        if (peek().type !== "rparen") {
          args.push(parseOr(depth + 1));
          while (peek().type === "comma") {
            consume();
            args.push(parseOr(depth + 1));
          }
        }
        if (peek().type !== "rparen") {
          throw new Error(`Missing closing parenthesis for function "${tok.value}".`);
        }
        consume();
        return { kind: "call", fn: fnName, args };
      }
      return { kind: "ident", name: tok.value };
    }
    throw new Error(`Unexpected token "${tok.value || "EOF"}" in expression.`);
  };

  try {
    const ast = parseOr(0);
    if (peek().type !== "eof") {
      return {
        ok: false,
        code: "INVALID_EXPRESSION",
        message: `Unexpected trailing token "${peek().value}".`,
      };
    }
    return { ok: true, ast };
  } catch (err) {
    return {
      ok: false,
      code: "INVALID_EXPRESSION",
      message: err instanceof Error ? err.message : "Failed to parse expression.",
    };
  }
}

export function collectIdentifiers(node: ExprNode, out = new Set<string>()): Set<string> {
  if (node.kind === "ident") {
    out.add(node.name);
  } else if (node.kind === "unary") {
    collectIdentifiers(node.operand, out);
  } else if (node.kind === "binary") {
    collectIdentifiers(node.left, out);
    collectIdentifiers(node.right, out);
  } else if (node.kind === "call") {
    for (const arg of node.args) collectIdentifiers(arg, out);
  }
  return out;
}

export function suggestClosestColumns(missing: string, available: string[]): string[] {
  const target = missing.toLowerCase();
  const scored = available
    .map((col) => {
      const lower = col.toLowerCase();
      let score = 0;
      if (lower.includes(target) || target.includes(lower)) score += 3;
      const prefixLen = Math.min(target.length, lower.length);
      for (let i = 0; i < prefixLen; i += 1) {
        if (target[i] === lower[i]) score += 1;
        else break;
      }
      return { col, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => `use column ${item.col}`);
  return ["ask the user for the missing value", ...scored];
}

export function validateExpressionColumns(
  ast: ExprNode,
  columnTypes: Map<string, ColumnType>,
  datasetName: string,
): StructuredToolError | null {
  const idents = collectIdentifiers(ast);
  const available = Array.from(columnTypes.keys());
  for (const name of idents) {
    if (!columnTypes.has(name)) {
      return {
        ok: false,
        code: "COLUMN_NOT_FOUND",
        field: name,
        message: `Column "${name}" not found in dataset "${datasetName}".`,
        suggestions: suggestClosestColumns(name, available),
      };
    }
  }
  return null;
}

function toDecimalOrNull(val: DataValue): Decimal | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number" && Number.isFinite(val)) return new Decimal(val);
  return null;
}

function parseUtcDate(val: DataValue): Date | null {
  if (typeof val !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function compareValues(left: DataValue, right: DataValue): number | null {
  if (left === null || right === null) return null;
  if (typeof left === "number" && typeof right === "number") {
    return new Decimal(left).comparedTo(new Decimal(right));
  }
  if (typeof left === "boolean" && typeof right === "boolean") {
    return Number(left) - Number(right);
  }
  return String(left).localeCompare(String(right));
}

export function evaluateExpression(node: ExprNode, row: DataRow): DataValue {
  switch (node.kind) {
    case "literal":
      return node.value;
    case "ident":
      return Object.prototype.hasOwnProperty.call(row, node.name) ? row[node.name] : null;
    case "unary": {
      const val = evaluateExpression(node.operand, row);
      if (node.op === "not") {
        if (val === null) return null;
        return !Boolean(val);
      }
      const d = toDecimalOrNull(val);
      return d ? d.neg().toNumber() : null;
    }
    case "binary": {
      if (node.op === "and") {
        const l = evaluateExpression(node.left, row);
        if (l === false) return false;
        const r = evaluateExpression(node.right, row);
        if (r === false) return false;
        if (l === null || r === null) return null;
        return Boolean(l) && Boolean(r);
      }
      if (node.op === "or") {
        const l = evaluateExpression(node.left, row);
        if (l === true) return true;
        const r = evaluateExpression(node.right, row);
        if (r === true) return true;
        if (l === null || r === null) return null;
        return Boolean(l) || Boolean(r);
      }

      const l = evaluateExpression(node.left, row);
      const r = evaluateExpression(node.right, row);

      if (["+", "-", "*", "/"].includes(node.op)) {
        const dl = toDecimalOrNull(l);
        const dr = toDecimalOrNull(r);
        // Null propagates through arithmetic rather than coercing to zero.
        if (!dl || !dr) return null;
        if (node.op === "+") return dl.plus(dr).toNumber();
        if (node.op === "-") return dl.minus(dr).toNumber();
        if (node.op === "*") return dl.times(dr).toNumber();
        if (dr.isZero()) return null;
        return dl.dividedBy(dr).toNumber();
      }

      if (node.op === "=") {
        if (l === null || r === null) return l === r;
        if (typeof l === "string" && typeof r === "string") return l === r;
        return compareValues(l, r) === 0;
      }
      if (node.op === "!=") {
        if (l === null || r === null) return l !== r;
        if (typeof l === "string" && typeof r === "string") return l !== r;
        return compareValues(l, r) !== 0;
      }

      const cmp = compareValues(l, r);
      if (cmp === null) return false;
      if (node.op === "<") return cmp < 0;
      if (node.op === "<=") return cmp <= 0;
      if (node.op === ">") return cmp > 0;
      if (node.op === ">=") return cmp >= 0;
      return null;
    }
    case "call": {
      const fn = node.fn;
      if (fn === "if") {
        const cond = evaluateExpression(node.args[0], row);
        return cond ? evaluateExpression(node.args[1], row) : evaluateExpression(node.args[2], row);
      }
      if (fn === "coalesce") {
        for (const arg of node.args) {
          const v = evaluateExpression(arg, row);
          if (v !== null && v !== undefined) return v;
        }
        return null;
      }
      const vals = node.args.map((arg) => evaluateExpression(arg, row));
      if (fn === "round") {
        const num = toDecimalOrNull(vals[0]);
        if (!num) return null;
        const dp = typeof vals[1] === "number" ? Math.max(0, Math.min(10, Math.trunc(vals[1]))) : 0;
        return num.toDecimalPlaces(dp, Decimal.ROUND_HALF_UP).toNumber();
      }
      if (fn === "abs") {
        const num = toDecimalOrNull(vals[0]);
        return num ? num.abs().toNumber() : null;
      }
      if (fn === "floor") {
        const num = toDecimalOrNull(vals[0]);
        return num ? num.floor().toNumber() : null;
      }
      if (fn === "ceil") {
        const num = toDecimalOrNull(vals[0]);
        return num ? num.ceil().toNumber() : null;
      }
      if (fn === "days_between" || fn === "hari_antar") {
        const d1 = parseUtcDate(vals[0]);
        const d2 = parseUtcDate(vals[1]);
        if (!d1 || !d2) return null;
        return Math.round((d2.getTime() - d1.getTime()) / 86_400_000);
      }
      if (fn === "month" || fn === "bulan") {
        const d = parseUtcDate(vals[0]);
        return d ? d.getUTCMonth() + 1 : null;
      }
      if (fn === "year") {
        const d = parseUtcDate(vals[0]);
        return d ? d.getUTCFullYear() : null;
      }
      if (fn === "lower") {
        return vals[0] === null ? null : String(vals[0]).toLowerCase();
      }
      if (fn === "upper") {
        return vals[0] === null ? null : String(vals[0]).toUpperCase();
      }
      if (fn === "contains") {
        if (vals[0] === null || vals[1] === null) return false;
        return String(vals[0]).toLowerCase().includes(String(vals[1]).toLowerCase());
      }
      if (fn === "concat") {
        return vals.map((v) => (v === null ? "" : String(v))).join("");
      }
      return null;
    }
  }
}
