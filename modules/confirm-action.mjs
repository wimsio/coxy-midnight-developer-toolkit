/** A visible one-digit confirmation; there is intentionally NO default approval. */
import * as readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

export function isApproved(text) { return String(text ?? '').trim() === '1'; }

export async function confirmPublicAction(action, description = '') {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('INTERACTIVE_TERMINAL_REQUIRED_FOR_TRANSACTION_APPROVAL');
  stdout.write('\n------------------------------------------------------------\n');
  stdout.write(`  TRANSACTION APPROVAL: ${action}\n`);
  if (description) stdout.write(`  ${description}\n`);
  stdout.write(`  1. ${String(action).replace(/[\r\n\x1b]/g,'')}\n`);
  stdout.write('  0. Cancel (default)\n');
  stdout.write('------------------------------------------------------------\n');
  const cli = readline.createInterface({input:stdin, output:stdout, terminal:true});
  try {
    while (true) {
      let answer;
      try {answer = await cli.question('  Choose [0]: ');}
      catch {return false;}
      answer = answer.trim();
      if (answer === '' || answer === '0') return false;
      if (isApproved(answer)) return true;
      stdout.write('  Choose 1 or 0. No transaction sent.\n');
    }
  } finally { cli.close(); }
}
