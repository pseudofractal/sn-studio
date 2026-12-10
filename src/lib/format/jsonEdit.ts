/**
 * Replace values inside JSON text without reformatting the rest. The note app writes floats such
 * as `60.0` and key orders that `JSON.stringify` would not keep; editing in place leaves every
 * character outside the replaced values as the app wrote it.
 */
import { FormatError } from './protobuf';

export type JsonPath = readonly (string | number)[];

export interface JsonReplacement {
  path: JsonPath;
  /** Serialised with `JSON.stringify`. */
  value: number | boolean | string;
}

interface Span {
  start: number;
  end: number;
}

const WHITESPACE = /\s/;

/** Record the text span of every value in the document by its path. */
class SpanScanner {
  readonly spans = new Map<string, Span>();
  private position = 0;

  constructor(private readonly text: string) {}

  scan(): void {
    this.value([]);
    this.skipWhitespace();
    if (this.position !== this.text.length) this.fail('unexpected text after the value');
  }

  private fail(message: string): never {
    throw new FormatError(`JSON at ${this.position}: ${message}`);
  }

  private skipWhitespace(): void {
    while (WHITESPACE.test(this.text[this.position] ?? '')) this.position++;
  }

  private expect(character: string): void {
    if (this.text[this.position] !== character) this.fail(`expected ${character}`);
    this.position++;
  }

  private value(path: JsonPath): void {
    this.skipWhitespace();
    const start = this.position;
    const first = this.text[this.position];
    if (first === '{') this.object(path);
    else if (first === '[') this.array(path);
    else if (first === '"') this.string();
    else this.literal();
    this.spans.set(JSON.stringify(path), { start, end: this.position });
  }

  private object(path: JsonPath): void {
    this.expect('{');
    this.skipWhitespace();
    if (this.text[this.position] === '}') {
      this.position++;
      return;
    }
    for (;;) {
      this.skipWhitespace();
      const keyStart = this.position;
      this.string();
      const key = JSON.parse(this.text.slice(keyStart, this.position)) as string;
      this.skipWhitespace();
      this.expect(':');
      this.value([...path, key]);
      this.skipWhitespace();
      if (this.text[this.position] === '}') {
        this.position++;
        return;
      }
      this.expect(',');
    }
  }

  private array(path: JsonPath): void {
    this.expect('[');
    this.skipWhitespace();
    if (this.text[this.position] === ']') {
      this.position++;
      return;
    }
    for (let index = 0; ; index++) {
      this.value([...path, index]);
      this.skipWhitespace();
      if (this.text[this.position] === ']') {
        this.position++;
        return;
      }
      this.expect(',');
    }
  }

  private string(): void {
    this.expect('"');
    while (this.position < this.text.length) {
      const character = this.text[this.position++];
      if (character === '\\') this.position++;
      else if (character === '"') return;
    }
    this.fail('unterminated string');
  }

  private literal(): void {
    const match = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(
      this.text.slice(this.position, this.position + 64),
    );
    if (!match) this.fail('unexpected character');
    this.position += match[0].length;
  }
}

/**
 * `text` with the values at the given paths replaced. Every path must exist; replacing a value
 * whose path holds an object or array replaces the whole container.
 */
export function replaceJsonValues(text: string, replacements: JsonReplacement[]): string {
  const scanner = new SpanScanner(text);
  scanner.scan();
  const edits = replacements.map(({ path, value }) => {
    const span = scanner.spans.get(JSON.stringify(path));
    if (!span) throw new FormatError(`JSON has no value at ${path.join('.')}`);
    return { ...span, text: JSON.stringify(value) };
  });
  edits.sort((first, second) => second.start - first.start);
  let result = text;
  for (const edit of edits) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result;
}
