import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : [],
  );

/**
 * A field named "id" hides the form's own `id` property, and React then drops the name and value of the pressed button
 * ("Delete" arrives as "Save"). Forms whose buttons carry a value must name that field something else.
 */
it('no form mixes a field named "id" with buttons that carry a value', () => {
  const bad = files(join(import.meta.dirname, "..")).flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(/<form[\s\S]*?<\/form>/g)]
      .map((m) => m[0])
      .filter(
        (b) =>
          /<input[^>]*name="id"|\{hidden\}/.test(b) &&
          /<(SubmitButton|button|Button)\b[^>]*\sname=/.test(b),
      )
      .map(() => f),
  );
  expect(bad).toEqual([]);
});
