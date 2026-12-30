import { readFileSync } from 'node:fs';

export { calculateQuote } from './workbench/pricing.mjs';

const read = file => readFileSync(new URL('./workbench/' + file, import.meta.url), 'utf8');

export const workbenchHTML = read('workbench.html');
export const workbenchCSS = read('workbench.css');
export const workbenchJS = read('workbench.mjs');
export const pricingJS = read('pricing.mjs');
