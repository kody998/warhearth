// Lets the tests load the browser's own files: they ask for ../shared/, which the server serves from the top folder.
import { register } from 'node:module';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
register('data:text/javascript,' + encodeURIComponent("export async function resolve(s, c, n) { return n(/^\\.\\.\\/shared\\//.test(s) && /\\/public\\/js\\//.test(c.parentURL || '') ? new URL('../../shared/' + s.slice(10), c.parentURL).href : s, c); }"));
