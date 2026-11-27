import { createInterface } from 'node:readline';
import { createPasswordCredential } from '../src/utils/passwordCredential.js';

function readHidden(prompt) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal to enter the password safely.');
  }

  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error) => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      if (error) {
        reject(error);
      } else {
        resolve(value);
      }
    };
    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') {
          finish(new Error('Password entry cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = Array.from(value).slice(0, -1).join('');
          continue;
        }
        value += character;
      }
    };

    process.stdout.write(prompt);
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

async function main() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const username = (await new Promise((resolve) => {
    terminal.question('Operator username: ', resolve);
  })).trim();
  terminal.close();

  if (!/^[A-Za-z0-9._-]{1,64}$/.test(username)) {
    throw new Error('Username may contain letters, numbers, periods, underscores, and hyphens.');
  }

  const password = await readHidden('Operator password (12+ characters): ');
  const confirmation = await readHidden('Confirm password: ');
  if (password !== confirmation) {
    throw new Error('Passwords do not match.');
  }

  const credential = await createPasswordCredential(password);
  const operator = { username, ...credential };
  process.stdout.write(`${JSON.stringify(operator)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
