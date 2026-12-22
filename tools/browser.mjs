import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';

export function browserOptions() {
  const executablePath = process.env.SNIPAK_CHROMIUM || process.env.SNIPAR_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : chromium.executablePath());
  return {executablePath,headless:true};
}
