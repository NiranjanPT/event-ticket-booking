// Search terms are user input that ends up inside a MongoDB $regex. Escaping every metacharacter
// makes the term match literally, so "C++ (live)" neither breaks the pattern nor widens it.
// Hand-written because RegExp.escape (ES2025) needs Node 24, and package.json allows Node 22.
export function escapeRegex(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
}
