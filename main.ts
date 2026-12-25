"use strict";

// JSONL object filter.
// Reads the single .in file in /input, writes every line that is a whole
// RFC 8259 JSON value whose top level is an object to /output/<id>.out,
// byte-for-byte as read, each followed by one LF. The output file is
// always written, even when nothing passes.

const fs = require("node:fs");
const path = require("node:path");

const INPUT_DIR = "/input";
const OUTPUT_DIR = "/output";
const LF = 0x0a;
const OPEN_BRACE = 0x7b; // '{'
const CLOSE_BRACE = 0x7d; // '}'

function isJsonSpaceByte(b) {
  // JSON white space is space, tab, CR, LF. LF never occurs inside a line
  // here because lines are split at LF, so only the first three are tested.
  return b === 0x20 || b === 0x09 || b === 0x0d;
}

function linePasses(data, start, end) {
  // Cheap gates: a line can only be an object when its first byte that is
  // not JSON white space is '{' and its last such byte is '}'. Anything
  // else is dropped unparsed; survivors are verified with JSON.parse.
  let i = start;
  while (i < end && isJsonSpaceByte(data[i])) i += 1;
  if (i >= end || data[i] !== OPEN_BRACE) return false;
  let j = end - 1;
  while (j > i && isJsonSpaceByte(data[j])) j -= 1;
  if (data[j] !== CLOSE_BRACE) return false;
  let value;
  try {
    value = JSON.parse(data.toString("utf8", start, end));
  } catch (err) {
    return false;
  }
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function main() {
  // Pick the input deterministically: readdir order is unspecified, so
  // sort the .in names before taking the first. Fail loudly when there is
  // no input file rather than crashing on an undefined name below.
  const names = fs
    .readdirSync(INPUT_DIR)
    .filter((name) => name.endsWith(".in"))
    .sort();
  if (names.length === 0) {
    throw new Error("no .in file found in " + INPUT_DIR);
  }
  const inputName = names[0];
  const id = inputName.slice(0, inputName.length - 3);
  const data = fs.readFileSync(path.join(INPUT_DIR, inputName));

  // The answer is never longer than the input plus one byte: every kept
  // line is copied as read, and only a kept last line that had no LF of
  // its own gains one.
  const out = Buffer.alloc(data.length + 1);
  let written = 0;
  let start = 0;
  const n = data.length;
  while (start < n) {
    let end = data.indexOf(LF, start);
    if (end === -1) end = n;
    if (linePasses(data, start, end)) {
      data.copy(out, written, start, end);
      written += end - start;
      out[written] = LF;
      written += 1;
    }
    start = end + 1;
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, id + ".out"), out.subarray(0, written));
}

main();
